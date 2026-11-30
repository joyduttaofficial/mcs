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
import { db } from '../firebase';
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

export interface StorefrontPayload {
  settings: SiteSettings;
  categories: CategoryItem[];
  products: Product[];
  branches: Branch[];
  catalogue: CatalogueItem[];
  reviews: CloudCustomerReview[];
  source: 'express' | 'cloud' | 'defaults';
}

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
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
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

export async function compressDataUrlForFirestore(
  file: File,
  maxChars = 68000
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  if (rawDataUrl.length <= maxChars && file.type === 'image/svg+xml') {
    return rawDataUrl;
  }

  return await new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const steps = [
        { maxDim: 1200, quality: 0.82 },
        { maxDim: 960, quality: 0.72 },
        { maxDim: 760, quality: 0.62 },
        { maxDim: 560, quality: 0.5 },
        { maxDim: 420, quality: 0.42 },
      ];

      for (const step of steps) {
        let { width, height } = img;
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
        ctx.drawImage(img, 0, 0, width, height);
        const candidate = canvas.toDataURL('image/jpeg', step.quality);
        if (candidate.length <= maxChars || step === steps[steps.length - 1]) {
          resolve(candidate);
          return;
        }
      }
      resolve(rawDataUrl.slice(0, maxChars));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function buildSanitizedSettingsDoc(settings: SiteSettings): Record<string, unknown> {
  return {
    brandName: clampString(settings.brandName || 'Modern Cloth Store', 120) || 'Modern Cloth Store',
    tagline: clampString(settings.tagline || '', 300),
    logoUrl: clampString(settings.logoUrl || '', 105000),
    logoHeightPx: Math.min(120, Math.max(24, Math.round(Number(settings.logoHeightPx || 48)))),
    showcaseOnlyMode: Boolean(settings.showcaseOnlyMode),
    heroHeadline: clampString(settings.heroHeadline || '', 240),
    heroSubtitle: clampString(settings.heroSubtitle || '', 600),
    heroCtaText: clampString(settings.heroCtaText || '', 80),
    heroImageUrl: clampString(settings.heroImageUrl || '', 105000),
    serviceHighlights: (settings.serviceHighlights || []).slice(0, 10),
    collections: (settings.collections || []).slice(0, 12),
    saleSectionTitle: clampString(settings.saleSectionTitle || '', 160),
    saleHeadline: clampString(settings.saleHeadline || '', 240),
    saleDescription: clampString(settings.saleDescription || '', 1000),
    saleCtaText: clampString(settings.saleCtaText || '', 80),
    salePromoCode: clampString(settings.salePromoCode || '', 40),
    saleImageUrl: clampString(settings.saleImageUrl || '', 105000),
    aboutHeroImageUrl: clampString(settings.aboutHeroImageUrl || '', 105000),
    shopBannerImageUrl: clampString(settings.shopBannerImageUrl || '', 105000),
    contactHeroImageUrl: clampString(settings.contactHeroImageUrl || '', 105000),
    footerPromoTitle: clampString(settings.footerPromoTitle || '', 160),
    footerPromoImageUrl: clampString(settings.footerPromoImageUrl || '', 105000),
    aboutHeroHeadline: clampString(settings.aboutHeroHeadline || '', 300),
    aboutHeroSubheadline: clampString(settings.aboutHeroSubheadline || '', 600),
    aboutStoryTitle: clampString(settings.aboutStoryTitle || '', 200),
    aboutStoryParagraphs: (settings.aboutStoryParagraphs || []).slice(0, 20),
    aboutCopy: clampString(settings.aboutCopy || '', 2000),
    historyHeadline: clampString(settings.historyHeadline || '', 240),
    historyIntro: clampString(settings.historyIntro || '', 600),
    milestones: (settings.milestones || []).slice(0, 20),
    leadershipTeam: (settings.leadershipTeam || []).slice(0, 20),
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
  let loadedAnyCloud = false;

  try {
    const settingsSnap = await getDoc(doc(db, 'storefront', 'settings'));
    if (settingsSnap.exists()) {
      const data = settingsSnap.data() as Partial<SiteSettings>;
      settings = { ...DEFAULT_STOREFRONT_SETTINGS, ...data };
      loadedAnyCloud = true;
    }
  } catch {
    // Use defaults cleanly if collection is empty or offline
  }

  try {
    const catSnap = await getDocs(
      query(collection(db, 'site_categories'), where('isPublished', '==', true))
    );
    if (!catSnap.empty) {
      categories = catSnap.docs
        .map((d) => d.data() as CategoryItem)
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.id - b.id);
      loadedAnyCloud = true;
    }
  } catch {
    // Fallback to built-in categories
  }

  try {
    const prodSnap = await getDocs(
      query(collection(db, 'site_products'), where('isPublished', '==', true))
    );
    if (!prodSnap.empty) {
      products = prodSnap.docs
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
            imageUrl: String(raw.imageUrl || ''),
            artworkKey: String(raw.artworkKey || ''),
            isFeatured: Boolean(raw.isFeatured),
            isNewArrival: Boolean(raw.isNewArrival),
            createdAt: toIsoDate(raw.createdAt),
          } satisfies Product;
        })
        .sort((a, b) => b.id - a.id);
      loadedAnyCloud = true;
    }
  } catch {
    // Fallback to built-in products
  }

  try {
    const branchSnap = await getDocs(
      query(collection(db, 'site_branches'), where('isPublished', '==', true))
    );
    if (!branchSnap.empty) {
      branches = branchSnap.docs
        .map((d) => d.data() as Branch)
        .sort((a, b) => a.id - b.id);
      loadedAnyCloud = true;
    }
  } catch {
    // Fallback to built-in branches
  }

  try {
    const catlogSnap = await getDocs(
      query(collection(db, 'site_catalogue'), where('isPublished', '==', true))
    );
    if (!catlogSnap.empty) {
      catalogue = catlogSnap.docs
        .map((d) => d.data() as CatalogueItem)
        .sort((a, b) => a.id - b.id);
      loadedAnyCloud = true;
    }
  } catch {
    // Fallback to built-in lookbook swatches
  }

  try {
    const revSnap = await getDocs(
      query(collection(db, 'reviews'), where('isPublished', '==', true))
    );
    if (!revSnap.empty) {
      const cloudReviews: CloudCustomerReview[] = revSnap.docs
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
      loadedAnyCloud = true;
    }
  } catch {
    // Fallback to built-in customer reviews
  }

  return {
    settings,
    categories,
    products,
    branches,
    catalogue,
    reviews,
    source: loadedAnyCloud ? 'cloud' : 'defaults',
  };
}

export async function ensureCloudCatalogSeeded(): Promise<void> {
  const settingsRef = doc(db, 'storefront', 'settings');
  const settingsSnap = await getDoc(settingsRef);
  if (!settingsSnap.exists()) {
    await setDoc(settingsRef, buildSanitizedSettingsDoc(DEFAULT_STOREFRONT_SETTINGS));
  }

  const catSnap = await getDocs(collection(db, 'site_categories'));
  if (catSnap.empty) {
    await Promise.all(
      DEFAULT_CATEGORIES.map((c) =>
        setDoc(doc(db, 'site_categories', `cat_${c.id}`), {
          id: c.id,
          name: clampString(c.name, 120),
          slug: slugifyLower(c.slug, `cat-${c.id}`),
          subtitle: clampString(c.subtitle, 240),
          description: clampString(c.description, 1000),
          imageUrl: clampString(c.imageUrl, 250000),
          displayOrder: Math.round(c.displayOrder),
          isPublished: true,
          updatedAt: serverTimestamp(),
        })
      )
    );
  }

  const prodSnap = await getDocs(collection(db, 'site_products'));
  if (prodSnap.empty) {
    await Promise.all(
      DEFAULT_PRODUCTS.map((p) =>
        setDoc(doc(db, 'site_products', `prod_${p.id}`), {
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
          imageUrl: clampString(p.imageUrl, 250000),
          artworkKey: clampString(p.artworkKey, 80),
          isFeatured: Boolean(p.isFeatured),
          isNewArrival: Boolean(p.isNewArrival),
          isPublished: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
  }

  const branchSnap = await getDocs(collection(db, 'site_branches'));
  if (branchSnap.empty) {
    await Promise.all(
      DEFAULT_BRANCHES.map((b) =>
        setDoc(doc(db, 'site_branches', `branch_${b.id}`), {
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
        })
      )
    );
  }

  const catlogSnap = await getDocs(collection(db, 'site_catalogue'));
  if (catlogSnap.empty) {
    await Promise.all(
      DEFAULT_CATALOGUE.map((c) =>
        setDoc(doc(db, 'site_catalogue', `catlog_${c.id}`), {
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
          imageUrl: clampString(c.imageUrl, 250000),
          isPublished: true,
          updatedAt: serverTimestamp(),
        })
      )
    );
  }
}

export async function saveCloudSettings(settings: SiteSettings): Promise<void> {
  const ref = doc(db, 'storefront', 'settings');
  const existing = await getDoc(ref);
  const payload = buildSanitizedSettingsDoc(settings);
  if (existing.exists()) {
    await updateDoc(ref, payload);
  } else {
    await setDoc(ref, payload);
  }
}

export async function saveCloudCategory(
  input: Partial<CategoryItem> & { id?: number },
  existingList: CategoryItem[]
): Promise<void> {
  await ensureCloudCatalogSeeded();
  const id = input.id || Math.max(0, ...existingList.map((c) => c.id)) + 1;
  const ref = doc(db, 'site_categories', `cat_${id}`);
  const snap = await getDoc(ref);
  const fields = {
    name: clampString(input.name || 'Category', 120) || 'Category',
    slug: slugifyLower(input.slug || input.name || '', `cat-${id}`),
    subtitle: clampString(input.subtitle || '', 240),
    description: clampString(input.description || '', 1000),
    imageUrl: clampString(input.imageUrl || '', 250000),
    displayOrder: Math.round(Number(input.displayOrder || 0)),
    isPublished: true,
    updatedAt: serverTimestamp(),
  };
  if (snap.exists()) {
    await updateDoc(ref, fields);
  } else {
    await setDoc(ref, { id, ...fields });
  }
}

export async function deleteCloudCategory(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  await deleteDoc(doc(db, 'site_categories', `cat_${id}`));
}

export async function saveCloudProduct(
  input: Partial<Product> & { id?: number },
  existingList: Product[]
): Promise<void> {
  await ensureCloudCatalogSeeded();
  const id = input.id || Math.max(0, ...existingList.map((p) => p.id)) + 1;
  const ref = doc(db, 'site_products', `prod_${id}`);
  const snap = await getDoc(ref);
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
    imageUrl: clampString(input.imageUrl || '', 250000),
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
}

export async function deleteCloudProduct(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  await deleteDoc(doc(db, 'site_products', `prod_${id}`));
}

export async function saveCloudBranch(
  input: Partial<Branch> & { id?: number },
  existingList: Branch[]
): Promise<void> {
  await ensureCloudCatalogSeeded();
  const id = input.id || Math.max(0, ...existingList.map((b) => b.id)) + 1;
  const ref = doc(db, 'site_branches', `branch_${id}`);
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
}

export async function deleteCloudBranch(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  await deleteDoc(doc(db, 'site_branches', `branch_${id}`));
}

export async function saveCloudCatalogueItem(
  input: Partial<CatalogueItem> & { id?: number },
  existingList: CatalogueItem[]
): Promise<void> {
  await ensureCloudCatalogSeeded();
  const id = input.id || Math.max(0, ...existingList.map((c) => c.id)) + 1;
  const ref = doc(db, 'site_catalogue', `catlog_${id}`);
  const snap = await getDoc(ref);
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
    imageUrl: clampString(input.imageUrl || '', 250000),
    isPublished: true,
    updatedAt: serverTimestamp(),
  };
  if (snap.exists()) {
    await updateDoc(ref, fields);
  } else {
    await setDoc(ref, { id, ...fields });
  }
}

export async function deleteCloudCatalogueItem(id: number): Promise<void> {
  await ensureCloudCatalogSeeded();
  await deleteDoc(doc(db, 'site_catalogue', `catlog_${id}`));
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
  await setDoc(doc(db, 'reviews', reviewDocId), payload);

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
  await updateDoc(doc(db, 'reviews', firestoreDocId), {
    isPublished: Boolean(isPublished),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCloudReview(firestoreDocId: string): Promise<void> {
  await deleteDoc(doc(db, 'reviews', firestoreDocId));
}
