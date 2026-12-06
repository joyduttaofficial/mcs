import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_BRANCHES,
  DEFAULT_CATALOGUE,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_REVIEWS,
  DEFAULT_STOREFRONT_SETTINGS,
} from '../data/defaultStorefront';
import type {
  Branch,
  CatalogueItem,
  CategoryItem,
  CustomerReview,
  Product,
  SiteSettings,
} from '../types/store';
import { BLUEPRINT_LIMITS, clampString } from '../utils/firebaseValidation';

export interface CloudCustomerReview extends CustomerReview {
  firestoreDocId?: string;
}

export interface StorefrontSyncMeta {
  localEditAt: string;
  cloudSyncedAt: string;
  hasUnsyncedLocalEdits: boolean;
}

export interface StorefrontPayload {
  settings: SiteSettings;
  categories: CategoryItem[];
  products: Product[];
  branches: Branch[];
  catalogue: CatalogueItem[];
  reviews: CloudCustomerReview[];
  source: 'express' | 'cloud' | 'defaults';
  hasCloudSettings?: boolean;
  hasCloudCategories?: boolean;
  hasCloudProducts?: boolean;
  hasCloudBranches?: boolean;
  hasCloudCatalogue?: boolean;
  hasCloudReviews?: boolean;
  settingsUpdatedAtIso?: string;
}

const RASTER_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MEDIA_POINTER_PREFIX = 'media://';

export function isJsonResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return res.ok && ct.includes('application/json');
}

export async function probeExpressBackend(timeoutMs = 2200): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('/api/health', {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!isJsonResponse(res)) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

function toIsoDate(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

function slugifyLower(input: string, fallback = 'item'): string {
  const clean = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || fallback;
}

export function extractReadableCloudError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Cloud database error.');
  let parsedMsg = raw;
  let pathHint = '';

  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
      if (parsed.error) parsedMsg = parsed.error;
      if (parsed.path) pathHint = parsed.path;
    } catch {
      // keep raw message
    }
  }

  const lower = parsedMsg.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return pathHint
      ? `Cloud permission denied for ${pathHint}. Please connect using joydutta398878@gmail.com.`
      : 'Cloud permission denied. Please connect using the authorized owner email (joydutta398878@gmail.com).';
  }
  if (lower.includes('client is offline') || lower.includes('unavailable')) {
    return 'Cloud Database is temporarily unreachable (offline). Check your internet connection and retry.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Cloud Database write quota or payload size limit reached. Try syncing again shortly.';
  }
  return parsedMsg;
}

async function runInBatches<T>(
  items: T[],
  worker: (item: T) => Promise<void>,
  batchSize = 4
): Promise<void> {
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    await Promise.all(slice.map((item) => worker(item)));
  }
}

function safeMediaId(input: string): string {
  const clean = input.replace(/[^a-zA-Z0-9_\-]+/g, '_').replace(/^_+|_+$/g, '');
  return (clean || `media_${Date.now()}`).slice(0, 110);
}

async function renderDataUrlWithinLimit(
  rawDataUrl: string,
  maxChars: number,
  preserveTransparency: boolean
): Promise<string> {
  return await new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      // If transparency requested (e.g. PNG/SVG logo), try crisp PNG first
      if (preserveTransparency) {
        const pngDims = [900, 680, 500, 360, 260];
        for (const maxDim of pngDims) {
          let { width, height } = img;
          if (!width || !height) {
            width = 512;
            height = 256;
          }
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const pngCandidate = canvas.toDataURL('image/png');
          if (pngCandidate.length <= maxChars && RASTER_DATA_URL_RE.test(pngCandidate)) {
            resolve(pngCandidate);
            return;
          }
        }
      }

      const steps = [
        { maxDim: 1400, quality: 0.88 },
        { maxDim: 1200, quality: 0.8 },
        { maxDim: 960, quality: 0.72 },
        { maxDim: 760, quality: 0.62 },
        { maxDim: 560, quality: 0.52 },
        { maxDim: 420, quality: 0.42 },
      ];

      for (const step of steps) {
        let { width, height } = img;
        if (!width || !height) {
          width = 800;
          height = 600;
        }
        if (width > step.maxDim || height > step.maxDim) {
          const ratio = Math.min(step.maxDim / width, step.maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        if (preserveTransparency) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        const candidate = canvas.toDataURL('image/jpeg', step.quality);
        if (candidate.length <= maxChars || step === steps[steps.length - 1]) {
          resolve(candidate);
          return;
        }
      }
      resolve(RASTER_DATA_URL_RE.test(rawDataUrl) ? rawDataUrl.slice(0, maxChars) : '');
    };
    img.onerror = () => resolve(RASTER_DATA_URL_RE.test(rawDataUrl) ? rawDataUrl.slice(0, maxChars) : '');
    img.src = rawDataUrl;
  });
}

export async function compressDataUrlForFirestore(
  file: File,
  maxChars = 280000,
  preserveTransparency = false
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const keepPng =
    preserveTransparency || file.type === 'image/png' || file.type === 'image/svg+xml';

  // Fast path if already a small valid raster image
  if (
    rawDataUrl.length <= maxChars &&
    RASTER_DATA_URL_RE.test(rawDataUrl) &&
    file.type !== 'image/svg+xml'
  ) {
    return rawDataUrl;
  }

  return await renderDataUrlWithinLimit(rawDataUrl, maxChars, keepPng);
}

async function convertLocalUploadToDataUrl(url: string): Promise<string> {
  if (!url.startsWith('/uploads/')) return url;
  try {
    const res = await fetch(url);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || (contentType && !contentType.startsWith('image/'))) {
      return url;
    }
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) {
      return url;
    }
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read local upload'));
      reader.readAsDataURL(blob);
    });
    const isPngOrSvg = blob.type === 'image/png' || blob.type === 'image/svg+xml';
    if (RASTER_DATA_URL_RE.test(rawDataUrl) && rawDataUrl.length <= 320000) {
      return rawDataUrl;
    }
    const rendered = await renderDataUrlWithinLimit(rawDataUrl, 280000, isPngOrSvg);
    return rendered || url;
  } catch {
    return url;
  }
}

async function upsertSiteMedia(mediaId: string, rawDataUrl: string): Promise<string> {
  const id = safeMediaId(mediaId);
  let dataUrl = rawDataUrl.trim();

  if (!RASTER_DATA_URL_RE.test(dataUrl) || dataUrl.length > 540000) {
    dataUrl = await renderDataUrlWithinLimit(dataUrl, 320000, dataUrl.includes('svg') || dataUrl.includes('png'));
  }

  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    throw new Error('Invalid image format for Cloud Storage');
  }

  const mimeType = match[1];
  const path = `site_media/${id}`;
  const ref = doc(db, 'site_media', id);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        dataUrl,
        mimeType,
        isPublished: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        dataUrl,
        mimeType,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return `${MEDIA_POINTER_PREFIX}${id}`;
}

async function externalizeImageUrl(
  preferredMediaId: string,
  rawUrl: string,
  mediaOverrideMap?: Record<string, string>
): Promise<string> {
  let url = (rawUrl || '').trim();
  if (!url) return '';
  if (url.startsWith(MEDIA_POINTER_PREFIX)) return url;

  if (mediaOverrideMap && mediaOverrideMap[url]) {
    url = mediaOverrideMap[url];
  } else if (url.startsWith('/uploads/')) {
    url = await convertLocalUploadToDataUrl(url);
  }

  if (url.startsWith('data:image/')) {
    return await upsertSiteMedia(preferredMediaId, url);
  }

  return clampString(url, 1000);
}

function resolveMediaPointer(rawUrl: string | undefined, mediaMap: Map<string, string>): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith(MEDIA_POINTER_PREFIX)) {
    const id = rawUrl.slice(MEDIA_POINTER_PREFIX.length);
    return mediaMap.get(id) || '';
  }
  return rawUrl;
}

async function prepareSettingsForCloud(
  settings: SiteSettings,
  mediaOverrideMap?: Record<string, string>
): Promise<Record<string, unknown>> {
  const [
    logoUrl,
    heroImageUrl,
    saleImageUrl,
    aboutHeroImageUrl,
    shopBannerImageUrl,
    contactHeroImageUrl,
    footerPromoImageUrl,
    collections,
    leadershipTeam,
  ] = await Promise.all([
    externalizeImageUrl('slot_logoUrl', settings.logoUrl || '', mediaOverrideMap),
    externalizeImageUrl('slot_heroImageUrl', settings.heroImageUrl || '', mediaOverrideMap),
    externalizeImageUrl('slot_saleImageUrl', settings.saleImageUrl || '', mediaOverrideMap),
    externalizeImageUrl('slot_aboutHeroImageUrl', settings.aboutHeroImageUrl || '', mediaOverrideMap),
    externalizeImageUrl('slot_shopBannerImageUrl', settings.shopBannerImageUrl || '', mediaOverrideMap),
    externalizeImageUrl('slot_contactHeroImageUrl', settings.contactHeroImageUrl || '', mediaOverrideMap),
    externalizeImageUrl('slot_footerPromoImageUrl', settings.footerPromoImageUrl || '', mediaOverrideMap),
    Promise.all(
      (settings.collections || []).slice(0, 12).map(async (c, i) => ({
        ...c,
        imageUrl: await externalizeImageUrl(`col_${c.id || i}`, c.imageUrl || '', mediaOverrideMap),
      }))
    ),
    Promise.all(
      (settings.leadershipTeam || []).slice(0, 20).map(async (m, i) => ({
        ...m,
        photoUrl: await externalizeImageUrl(`face_${m.id || i}`, m.photoUrl || '', mediaOverrideMap),
      }))
    ),
  ]);

  return {
    brandName: clampString(settings.brandName || 'Modern Cloth Store', 120) || 'Modern Cloth Store',
    tagline: clampString(settings.tagline || '', 300),
    logoUrl: clampString(logoUrl, 105000),
    logoHeightPx: Math.min(120, Math.max(24, Math.round(Number(settings.logoHeightPx || 48)))),
    showcaseOnlyMode: Boolean(settings.showcaseOnlyMode),
    heroHeadline: clampString(settings.heroHeadline || '', 240),
    heroSubtitle: clampString(settings.heroSubtitle || '', 600),
    heroCtaText: clampString(settings.heroCtaText || '', 80),
    heroImageUrl: clampString(heroImageUrl, 105000),
    serviceHighlights: (settings.serviceHighlights || []).slice(0, 10),
    collections,
    saleSectionTitle: clampString(settings.saleSectionTitle || '', 160),
    saleHeadline: clampString(settings.saleHeadline || '', 240),
    saleDescription: clampString(settings.saleDescription || '', 1000),
    saleCtaText: clampString(settings.saleCtaText || '', 80),
    salePromoCode: clampString(settings.salePromoCode || '', 40),
    saleImageUrl: clampString(saleImageUrl, 105000),
    aboutHeroImageUrl: clampString(aboutHeroImageUrl, 105000),
    shopBannerImageUrl: clampString(shopBannerImageUrl, 105000),
    contactHeroImageUrl: clampString(contactHeroImageUrl, 105000),
    footerPromoTitle: clampString(settings.footerPromoTitle || '', 160),
    footerPromoImageUrl: clampString(footerPromoImageUrl, 105000),
    aboutHeroHeadline: clampString(settings.aboutHeroHeadline || '', 300),
    aboutHeroSubheadline: clampString(settings.aboutHeroSubheadline || '', 600),
    aboutStoryTitle: clampString(settings.aboutStoryTitle || '', 200),
    aboutStoryParagraphs: (settings.aboutStoryParagraphs || []).slice(0, 20),
    aboutCopy: clampString(settings.aboutCopy || '', 2000),
    historyHeadline: clampString(settings.historyHeadline || '', 240),
    historyIntro: clampString(settings.historyIntro || '', 600),
    milestones: (settings.milestones || []).slice(0, 20),
    leadershipTeam,
    whyChooseUs: (settings.whyChooseUs || []).slice(0, 12),
    aboutStats: (settings.aboutStats || []).slice(0, 10),
    tailoringSteps: (settings.tailoringSteps || []).slice(0, 12),
    hqAddress: clampString(settings.hqAddress || '', 300),
    supportPhone: clampString(settings.supportPhone || '', 60),
    whatsappPhone: clampString(settings.whatsappPhone || '', 60),
    showroomHours: clampString(settings.showroomHours || '', 160),
    contactEmail: clampString(settings.contactEmail || '', 160),
    copyrightText: clampString(settings.copyrightText || '', 200),
    exchangePolicyText: clampString(settings.exchangePolicyText || '', 1000),
    isPublished: true,
    updatedAt: serverTimestamp(),
  };
}

export async function loadCloudStorefront(): Promise<StorefrontPayload> {
  let settings: SiteSettings = { ...DEFAULT_STOREFRONT_SETTINGS };
  let categories: CategoryItem[] = [...DEFAULT_CATEGORIES];
  let products: Product[] = [...DEFAULT_PRODUCTS];
  let branches: Branch[] = [...DEFAULT_BRANCHES];
  let catalogue: CatalogueItem[] = [...DEFAULT_CATALOGUE];
  let reviews: CloudCustomerReview[] = [...DEFAULT_REVIEWS];

  let hasCloudSettings = false;
  let hasCloudCategories = false;
  let hasCloudProducts = false;
  let hasCloudBranches = false;
  let hasCloudCatalogue = false;
  let hasCloudReviews = false;
  let settingsUpdatedAtIso = '';

  const mediaMap = new Map<string, string>();

  const [
    mediaRes,
    settingsRes,
    catRes,
    prodRes,
    branchRes,
    catlogRes,
    revRes,
  ] = await Promise.allSettled([
    getDocs(query(collection(db, 'site_media'), where('isPublished', '==', true))),
    getDoc(doc(db, 'storefront', 'settings')),
    getDocs(query(collection(db, 'site_categories'), where('isPublished', '==', true))),
    getDocs(query(collection(db, 'site_products'), where('isPublished', '==', true))),
    getDocs(query(collection(db, 'site_branches'), where('isPublished', '==', true))),
    getDocs(query(collection(db, 'site_catalogue'), where('isPublished', '==', true))),
    getDocs(query(collection(db, 'reviews'), where('isPublished', '==', true))),
  ]);

  if (mediaRes.status === 'fulfilled' && !mediaRes.value.empty) {
    mediaRes.value.docs.forEach((d) => {
      const raw = d.data() as { id?: string; dataUrl?: string };
      if (raw?.dataUrl) {
        mediaMap.set(raw.id || d.id, raw.dataUrl);
      }
    });
  }

  if (settingsRes.status === 'fulfilled' && settingsRes.value.exists()) {
    const raw = settingsRes.value.data() as Partial<SiteSettings> & { updatedAt?: unknown };
    settingsUpdatedAtIso = raw.updatedAt ? toIsoDate(raw.updatedAt) : '';
    const merged: SiteSettings = { ...DEFAULT_STOREFRONT_SETTINGS, ...raw };
    settings = {
      ...merged,
      logoUrl: resolveMediaPointer(merged.logoUrl, mediaMap),
      heroImageUrl: resolveMediaPointer(merged.heroImageUrl, mediaMap),
      saleImageUrl: resolveMediaPointer(merged.saleImageUrl, mediaMap),
      aboutHeroImageUrl: resolveMediaPointer(merged.aboutHeroImageUrl, mediaMap),
      shopBannerImageUrl: resolveMediaPointer(merged.shopBannerImageUrl, mediaMap),
      contactHeroImageUrl: resolveMediaPointer(merged.contactHeroImageUrl, mediaMap),
      footerPromoImageUrl: resolveMediaPointer(merged.footerPromoImageUrl, mediaMap),
      collections: (merged.collections || []).map((c) => ({
        ...c,
        imageUrl: resolveMediaPointer(c.imageUrl, mediaMap),
      })),
      leadershipTeam: (merged.leadershipTeam || []).map((m) => ({
        ...m,
        photoUrl: resolveMediaPointer(m.photoUrl, mediaMap),
      })),
    };
    hasCloudSettings = true;
  }

  if (catRes.status === 'fulfilled' && !catRes.value.empty) {
    categories = catRes.value.docs
      .map((d) => {
        const c = d.data() as CategoryItem;
        return {
          ...c,
          imageUrl: resolveMediaPointer(c.imageUrl, mediaMap),
        };
      })
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.id - b.id);
    hasCloudCategories = true;
  }

  if (prodRes.status === 'fulfilled' && !prodRes.value.empty) {
    products = prodRes.value.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: Number(raw.id),
          name: String(raw.name || ''),
          subtitle: String(raw.subtitle || ''),
          slug: String(raw.slug || ''),
          sku: String(raw.sku || ''),
          category: String(raw.category || 'suiting'),
          price: Number(raw.price || 0),
          discountPrice:
            raw.discountPrice === null || raw.discountPrice === undefined
              ? null
              : Number(raw.discountPrice),
          stock: Number(raw.stock || 0),
          fabricType: String(raw.fabricType || ''),
          sizes: Array.isArray(raw.sizes) ? raw.sizes.map(String) : [],
          description: String(raw.description || ''),
          imageUrl: resolveMediaPointer(String(raw.imageUrl || ''), mediaMap),
          artworkKey: String(raw.artworkKey || ''),
          isFeatured: Boolean(raw.isFeatured),
          isNewArrival: Boolean(raw.isNewArrival),
          createdAt: toIsoDate(raw.createdAt),
        } satisfies Product;
      })
      .sort((a, b) => b.id - a.id);
    hasCloudProducts = true;
  }

  if (branchRes.status === 'fulfilled' && !branchRes.value.empty) {
    branches = branchRes.value.docs
      .map((d) => d.data() as Branch)
      .sort((a, b) => a.id - b.id);
    hasCloudBranches = true;
  }

  if (catlogRes.status === 'fulfilled' && !catlogRes.value.empty) {
    catalogue = catlogRes.value.docs
      .map((d) => {
        const item = d.data() as CatalogueItem;
        return {
          ...item,
          imageUrl: resolveMediaPointer(item.imageUrl, mediaMap),
        };
      })
      .sort((a, b) => a.id - b.id);
    hasCloudCatalogue = true;
  }

  if (revRes.status === 'fulfilled' && !revRes.value.empty) {
    const cloudReviews: CloudCustomerReview[] = revRes.value.docs
      .map((d, idx) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: 10000 + idx,
          firestoreDocId: d.id,
          customerName: String(raw.customerName || 'Patron'),
          customerCity: String(raw.customerCity || 'Jashore'),
          productId:
            typeof raw.productId === 'number' && raw.productId > 0 ? raw.productId : null,
          productName: String(raw.productName || 'General Showroom Experience'),
          rating: Math.min(5, Math.max(1, Number(raw.rating || 5))),
          title: String(raw.title || ''),
          comment: String(raw.comment || ''),
          isPublished: Boolean(raw.isPublished),
          createdAt: toIsoDate(raw.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    reviews = [...cloudReviews, ...DEFAULT_REVIEWS];
    hasCloudReviews = true;
  }

  const loadedAnyCloud =
    hasCloudSettings ||
    hasCloudCategories ||
    hasCloudProducts ||
    hasCloudBranches ||
    hasCloudCatalogue ||
    hasCloudReviews;

  return {
    settings,
    categories,
    products,
    branches,
    catalogue,
    reviews,
    source: loadedAnyCloud ? 'cloud' : 'defaults',
    hasCloudSettings,
    hasCloudCategories,
    hasCloudProducts,
    hasCloudBranches,
    hasCloudCatalogue,
    hasCloudReviews,
    settingsUpdatedAtIso,
  };
}

export async function ensureCloudCatalogSeeded(snapshot?: {
  categories?: CategoryItem[];
  products?: Product[];
  branches?: Branch[];
  catalogue?: CatalogueItem[];
}): Promise<void> {
  const settingsPath = 'storefront/settings';
  const settingsRef = doc(db, 'storefront', 'settings');
  try {
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      const payload = await prepareSettingsForCloud(DEFAULT_STOREFRONT_SETTINGS);
      await setDoc(settingsRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, settingsPath);
  }

  let catEmpty = false;
  try {
    const catSnap = await getDocs(
      query(collection(db, 'site_categories'), where('isPublished', '==', true))
    );
    catEmpty = catSnap.empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'site_categories');
  }
  if (catEmpty) {
    const sourceCats = snapshot?.categories?.length ? snapshot.categories : DEFAULT_CATEGORIES;
    await runInBatches(sourceCats, async (c) => {
      const path = `site_categories/cat_${c.id}`;
      try {
        const imageUrl = await externalizeImageUrl(`cat_${c.id}`, c.imageUrl || '');
        await setDoc(doc(db, 'site_categories', `cat_${c.id}`), {
          id: c.id,
          name: clampString(c.name, 120),
          slug: slugifyLower(c.slug, `cat-${c.id}`),
          subtitle: clampString(c.subtitle, 240),
          description: clampString(c.description, 1000),
          imageUrl: clampString(imageUrl, 250000),
          displayOrder: Math.round(c.displayOrder),
          isPublished: true,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    });
  }

  let prodEmpty = false;
  try {
    const prodSnap = await getDocs(
      query(collection(db, 'site_products'), where('isPublished', '==', true))
    );
    prodEmpty = prodSnap.empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'site_products');
  }
  if (prodEmpty) {
    const sourceProds = snapshot?.products?.length ? snapshot.products : DEFAULT_PRODUCTS;
    await runInBatches(sourceProds, async (p) => {
      const path = `site_products/prod_${p.id}`;
      try {
        const imageUrl = await externalizeImageUrl(`prod_${p.id}`, p.imageUrl || '');
        await setDoc(doc(db, 'site_products', `prod_${p.id}`), {
          id: p.id,
          name: clampString(p.name, 160),
          subtitle: clampString(p.subtitle, 240),
          slug: slugifyLower(p.slug, `product-${p.id}`),
          sku: clampString(p.sku, 60),
          category: clampString(p.category, 80),
          price: Number(p.price),
          discountPrice: p.discountPrice,
          stock: Math.round(p.stock),
          fabricType: clampString(p.fabricType, 160),
          sizes: p.sizes.slice(0, 20),
          description: clampString(p.description, 2000),
          imageUrl: clampString(imageUrl, 250000),
          artworkKey: clampString(p.artworkKey, 80),
          isFeatured: Boolean(p.isFeatured),
          isNewArrival: Boolean(p.isNewArrival),
          isPublished: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    });
  }

  let branchEmpty = false;
  try {
    const branchSnap = await getDocs(
      query(collection(db, 'site_branches'), where('isPublished', '==', true))
    );
    branchEmpty = branchSnap.empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'site_branches');
  }
  if (branchEmpty) {
    const sourceBranches = snapshot?.branches?.length ? snapshot.branches : DEFAULT_BRANCHES;
    await runInBatches(sourceBranches, async (b) => {
      const path = `site_branches/branch_${b.id}`;
      try {
        await setDoc(doc(db, 'site_branches', `branch_${b.id}`), {
          id: b.id,
          name: clampString(b.name, 160),
          city: clampString(b.city, 80),
          address: clampString(b.address, 300),
          phone: clampString(b.phone, 60),
          hours: clampString(b.hours, 160),
          mapsUrl: clampString(b.mapsUrl, 500),
          hasTailoring: Boolean(b.hasTailoring),
          isFlagship: Boolean(b.isFlagship),
          isPublished: true,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    });
  }

  let catlogEmpty = false;
  try {
    const catlogSnap = await getDocs(
      query(collection(db, 'site_catalogue'), where('isPublished', '==', true))
    );
    catlogEmpty = catlogSnap.empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'site_catalogue');
  }
  if (catlogEmpty) {
    const sourceCatlog = snapshot?.catalogue?.length ? snapshot.catalogue : DEFAULT_CATALOGUE;
    await runInBatches(sourceCatlog, async (c) => {
      const path = `site_catalogue/catlog_${c.id}`;
      try {
        const imageUrl = await externalizeImageUrl(`catlog_${c.id}`, c.imageUrl || '');
        await setDoc(doc(db, 'site_catalogue', `catlog_${c.id}`), {
          id: c.id,
          title: clampString(c.title, 160),
          code: clampString(c.code, 60),
          category: c.category === 'shirting' ? 'shirting' : 'suiting',
          season: clampString(c.season, 120),
          composition: clampString(c.composition, 200),
          weightGsm: clampString(c.weightGsm, 60),
          colorHex: clampString(c.colorHex, 30),
          patternType: c.patternType,
          pricePerMeter: Number(c.pricePerMeter),
          description: clampString(c.description, 1500),
          imageUrl: clampString(imageUrl, 250000),
          isPublished: true,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    });
  }
}

export async function publishEntireStorefrontToCloud(data: {
  settings: SiteSettings;
  categories: CategoryItem[];
  products: Product[];
  branches: Branch[];
  catalogue: CatalogueItem[];
  mediaOverrideMap?: Record<string, string>;
}): Promise<void> {
  await saveCloudSettings(data.settings, data.mediaOverrideMap);
  await runInBatches(
    data.categories,
    (c) => saveCloudCategory(c, data.categories, false, data.mediaOverrideMap),
    4
  );
  await runInBatches(
    data.products,
    (p) => saveCloudProduct(p, data.products, false, data.mediaOverrideMap),
    4
  );
  await runInBatches(
    data.branches,
    (b) => saveCloudBranch(b, data.branches, false),
    4
  );
  await runInBatches(
    data.catalogue,
    (c) => saveCloudCatalogueItem(c, data.catalogue, false, data.mediaOverrideMap),
    4
  );
}

export async function saveCloudSettings(
  settings: SiteSettings,
  mediaOverrideMap?: Record<string, string>
): Promise<void> {
  const path = 'storefront/settings';
  const ref = doc(db, 'storefront', 'settings');
  try {
    const [existing, payload] = await Promise.all([
      getDoc(ref),
      prepareSettingsForCloud(settings, mediaOverrideMap),
    ]);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudCategory(
  input: Partial<CategoryItem> & { id?: number },
  existingList: CategoryItem[],
  seedIfMissing = true,
  mediaOverrideMap?: Record<string, string>
): Promise<void> {
  if (seedIfMissing) {
    await ensureCloudCatalogSeeded({ categories: existingList });
  }
  const id = input.id || Math.max(0, ...existingList.map((c) => c.id)) + 1;
  const path = `site_categories/cat_${id}`;
  const ref = doc(db, 'site_categories', `cat_${id}`);
  try {
    const [snap, storedImageUrl] = await Promise.all([
      getDoc(ref),
      externalizeImageUrl(`cat_${id}`, input.imageUrl || '', mediaOverrideMap),
    ]);
    const fields = {
      name: clampString(input.name || 'Category', 120) || 'Category',
      slug: slugifyLower(input.slug || input.name || '', `cat-${id}`),
      subtitle: clampString(input.subtitle || '', 240),
      description: clampString(input.description || '', 1000),
      imageUrl: clampString(storedImageUrl, 250000),
      displayOrder: Math.round(Number(input.displayOrder || 0)),
      isPublished: true,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, { id, ...fields });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudCategory(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  const path = `site_categories/cat_${id}`;
  try {
    await deleteDoc(doc(db, 'site_categories', `cat_${id}`));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudProduct(
  input: Partial<Product> & { id?: number },
  existingList: Product[],
  seedIfMissing = true,
  mediaOverrideMap?: Record<string, string>
): Promise<void> {
  if (seedIfMissing) {
    await ensureCloudCatalogSeeded({ products: existingList });
  }
  const id = input.id || Math.max(0, ...existingList.map((p) => p.id)) + 1;
  const path = `site_products/prod_${id}`;
  const ref = doc(db, 'site_products', `prod_${id}`);
  try {
    const [snap, storedImageUrl] = await Promise.all([
      getDoc(ref),
      externalizeImageUrl(`prod_${id}`, input.imageUrl || '', mediaOverrideMap),
    ]);
    const fields = {
      name: clampString(input.name || 'Product', 160) || 'Product',
      subtitle: clampString(input.subtitle || '', 240),
      slug: slugifyLower(input.slug || input.name || '', `product-${id}`),
      sku: clampString(input.sku || `MCS-${id}`, 60) || `MCS-${id}`,
      category: clampString(input.category || 'suiting', 80) || 'suiting',
      price: Math.max(0, Number(input.price || 0)),
      discountPrice:
        input.discountPrice === null || input.discountPrice === undefined || input.discountPrice === 0
          ? null
          : Math.max(0, Number(input.discountPrice)),
      stock: Math.max(0, Math.round(Number(input.stock ?? 0))),
      fabricType: clampString(input.fabricType || '100% Cotton', 160),
      sizes: (input.sizes || ['Standard']).slice(0, 20),
      description: clampString(input.description || '', 2000),
      imageUrl: clampString(storedImageUrl, 250000),
      artworkKey: clampString(input.artworkKey || '', 80),
      isFeatured: Boolean(input.isFeatured),
      isNewArrival: Boolean(input.isNewArrival),
      isPublished: true,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        id,
        ...fields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudProduct(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  const path = `site_products/prod_${id}`;
  try {
    await deleteDoc(doc(db, 'site_products', `prod_${id}`));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudBranch(
  input: Partial<Branch> & { id?: number },
  existingList: Branch[],
  seedIfMissing = true
): Promise<void> {
  if (seedIfMissing) {
    await ensureCloudCatalogSeeded({ branches: existingList });
  }
  const id = input.id || Math.max(0, ...existingList.map((b) => b.id)) + 1;
  const path = `site_branches/branch_${id}`;
  const ref = doc(db, 'site_branches', `branch_${id}`);
  try {
    const snap = await getDoc(ref);
    const fields = {
      name: clampString(input.name || 'Showroom Branch', 160) || 'Showroom Branch',
      city: clampString(input.city || 'Jashore', 80) || 'Jashore',
      address: clampString(input.address || '', 300) || 'Jashore',
      phone: clampString(input.phone || '', 60) || '+880 1753-503305',
      hours: clampString(input.hours || '', 160),
      mapsUrl: clampString(input.mapsUrl || '', 500),
      hasTailoring: Boolean(input.hasTailoring),
      isFlagship: Boolean(input.isFlagship),
      isPublished: true,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, { id, ...fields });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudBranch(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  const path = `site_branches/branch_${id}`;
  try {
    await deleteDoc(doc(db, 'site_branches', `branch_${id}`));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudCatalogueItem(
  input: Partial<CatalogueItem> & { id?: number },
  existingList: CatalogueItem[],
  seedIfMissing = true,
  mediaOverrideMap?: Record<string, string>
): Promise<void> {
  if (seedIfMissing) {
    await ensureCloudCatalogSeeded({ catalogue: existingList });
  }
  const id = input.id || Math.max(0, ...existingList.map((c) => c.id)) + 1;
  const path = `site_catalogue/catlog_${id}`;
  const ref = doc(db, 'site_catalogue', `catlog_${id}`);
  try {
    const [snap, storedImageUrl] = await Promise.all([
      getDoc(ref),
      externalizeImageUrl(`catlog_${id}`, input.imageUrl || '', mediaOverrideMap),
    ]);
    const fields = {
      title: clampString(input.title || 'Fabric Swatch', 160) || 'Fabric Swatch',
      code: clampString(input.code || `CAT-${id}`, 60) || `CAT-${id}`,
      category: input.category === 'shirting' ? 'shirting' : 'suiting',
      season: clampString(input.season || 'All-Season', 120),
      composition: clampString(input.composition || '', 200),
      weightGsm: clampString(input.weightGsm || '', 60),
      colorHex: clampString(input.colorHex || '#243142', 30),
      patternType: input.patternType || 'twill',
      pricePerMeter: Math.max(0, Number(input.pricePerMeter || 0)),
      description: clampString(input.description || '', 1500),
      imageUrl: clampString(storedImageUrl, 250000),
      isPublished: true,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, { id, ...fields });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudCatalogueItem(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  const path = `site_catalogue/catlog_${id}`;
  try {
    await deleteDoc(doc(db, 'site_catalogue', `catlog_${id}`));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitCloudReview(params: {
  authorId: string;
  customerName: string;
  customerCity: string;
  productId: number | null;
  productName: string;
  rating: number;
  title: string;
  comment: string;
}): Promise<CloudCustomerReview> {
  const reviewDocId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `reviews/${reviewDocId}`;
  const payload: Record<string, unknown> = {
    authorId: params.authorId,
    customerName: clampString(params.customerName, BLUEPRINT_LIMITS.review.customerNameMax),
    customerCity:
      clampString(params.customerCity || 'Jashore', BLUEPRINT_LIMITS.review.customerCityMax) ||
      'Jashore',
    productName: clampString(
      params.productName || 'General Showroom Experience',
      BLUEPRINT_LIMITS.review.productNameMax
    ),
    rating: Math.min(5, Math.max(1, Math.round(Number(params.rating || 5)))),
    title: clampString(params.title, BLUEPRINT_LIMITS.review.titleMax),
    comment: clampString(params.comment, BLUEPRINT_LIMITS.review.commentMax),
    isPublished: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.productId && Number.isInteger(params.productId) && params.productId >= 0) {
    payload.productId = params.productId;
  }
  try {
    await setDoc(doc(db, 'reviews', reviewDocId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: Date.now(),
    firestoreDocId: reviewDocId,
    customerName: String(payload.customerName),
    customerCity: String(payload.customerCity),
    productId: params.productId,
    productName: String(payload.productName),
    rating: Number(payload.rating),
    title: String(payload.title),
    comment: String(payload.comment),
    isPublished: true,
    createdAt: new Date().toISOString(),
  };
}

export async function loadAllCloudReviewsForAdmin(): Promise<CloudCustomerReview[]> {
  let docs = [] as Awaited<ReturnType<typeof getDocs>>['docs'];
  try {
    const snap = await getDocs(collection(db, 'reviews'));
    docs = snap.docs;
  } catch {
    try {
      const pubSnap = await getDocs(
        query(collection(db, 'reviews'), where('isPublished', '==', true))
      );
      docs = pubSnap.docs;
    } catch {
      return [...DEFAULT_REVIEWS];
    }
  }

  if (docs.length === 0) return [...DEFAULT_REVIEWS];
  const cloudList: CloudCustomerReview[] = docs
    .map((d, idx) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: 10000 + idx,
        firestoreDocId: d.id,
        customerName: String(raw.customerName || 'Patron'),
        customerCity: String(raw.customerCity || 'Jashore'),
        productId:
          typeof raw.productId === 'number' && raw.productId > 0 ? raw.productId : null,
        productName: String(raw.productName || 'General Showroom Experience'),
        rating: Math.min(5, Math.max(1, Number(raw.rating || 5))),
        title: String(raw.title || ''),
        comment: String(raw.comment || ''),
        isPublished: Boolean(raw.isPublished),
        createdAt: toIsoDate(raw.createdAt),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...cloudList, ...DEFAULT_REVIEWS];
}

export async function moderateCloudReview(
  firestoreDocId: string,
  isPublished: boolean
): Promise<void> {
  const path = `reviews/${firestoreDocId}`;
  try {
    await updateDoc(doc(db, 'reviews', firestoreDocId), {
      isPublished: Boolean(isPublished),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudReview(firestoreDocId: string): Promise<void> {
  const path = `reviews/${firestoreDocId}`;
  try {
    await deleteDoc(doc(db, 'reviews', firestoreDocId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
