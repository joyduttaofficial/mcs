import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  Check,
  Cloud,
  CloudOff,
  Edit3,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Layers,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Sliders,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_BRANCHES,
  DEFAULT_CATALOGUE,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_STOREFRONT_SETTINGS,
} from '../data/defaultStorefront';
import {
  compressDataUrlForFirestore,
  deleteCloudBranch,
  deleteCloudCatalogueItem,
  deleteCloudCategory,
  deleteCloudProduct,
  deleteCloudReview,
  extractReadableCloudError,
  isJsonResponse,
  loadAllCloudReviewsForAdmin,
  loadCloudStorefront,
  moderateCloudReview,
  publishEntireStorefrontToCloud,
  saveCloudBranch,
  saveCloudCatalogueItem,
  saveCloudCategory,
  saveCloudProduct,
  saveCloudSettings,
  type CloudCustomerReview,
  type StorefrontSyncMeta,
} from '../services/cloudStorefront';
import type {
  Branch,
  CatalogueItem,
  CategoryItem,
  DashboardMetrics,
  Inquiry,
  LeadershipMember,
  NewsletterSubscriber,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  PromoCode,
  SiteSettings,
} from '../types/store';
import { formatBDT, formatCategoryLabel, formatShortDate } from '../utils/format';
import { ProductVisual } from './ProductVisual';

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'cms'
  | 'branches-catalogue'
  | 'promos-inbox';

interface AdminDashboardProps {
  onExitAdmin: () => void;
  onStorefrontDataChanged: () => void;
}

let inMemoryAdminToken = '';

function readStoredAdminToken(): string {
  return inMemoryAdminToken;
}

function writeStoredAdminToken(value: string): void {
  inMemoryAdminToken = value;
}

const STUDIO_PRESET_IMAGES = [
  { label: 'Charcoal Tailored Suit', url: '/src/assets/images/hero_tailored_suit_1795888771973.jpg' },
  { label: 'Suiting Portrait', url: '/src/assets/images/collection_suiting_1795888772628.jpg' },
  { label: 'Shirting Portrait', url: '/src/assets/images/collection_shirting_1795888773581.jpg' },
  { label: 'Readymades Lookbook', url: '/src/assets/images/collection_readymades_1795888773572.jpg' },
  { label: 'Showroom Interior', url: '/src/assets/images/showroom_sale_banner_1795888774122.jpg' },
  { label: 'Dress Shirt & Tie Studio', url: '/src/assets/images/product_dress_shirt_studio_1795888774860.jpg' },
];

export function AdminDashboard({
  onExitAdmin,
  onStorefrontDataChanged,
}: AdminDashboardProps) {
  const {
    user: cloudUser,
    isAdmin: cloudIsAdmin,
    authBusy: cloudAuthBusy,
    authError: cloudAuthError,
    cloudConnection,
    cloudCheckingConnection,
    verifyCloudConnection,
    signInWithGoogle: connectCloudOwner,
    signOutUser: disconnectCloudOwner,
    clearAuthError: clearCloudAuthError,
  } = useAuth();

  const [serverReachable, setServerReachable] = useState(true);
  const [token, setToken] = useState<string>(() => readStoredAdminToken());
  const [authStatus, setAuthStatus] = useState<{
    loaded: boolean;
    authenticated: boolean;
    username: string;
    isPermanent: boolean;
    setupRequired: boolean;
    envConfigured: boolean;
  }>({
    loaded: false,
    authenticated: false,
    username: '',
    isPermanent: false,
    setupRequired: false,
    envConfigured: false,
  });

  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [credCurrentPassword, setCredCurrentPassword] = useState('');
  const [credNewUsername, setCredNewUsername] = useState('');
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [credError, setCredError] = useState('');
  const [credSuccess, setCredSuccess] = useState('');
  const [credBusy, setCredBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState('');
  const [cloudSyncedAt, setCloudSyncedAt] = useState('');
  const [hasUnsyncedLocalEdits, setHasUnsyncedLocalEdits] = useState(false);
  const uploadedDataUrlCacheRef = useRef<Record<string, string>>({});
  const autoCloudReconcileRef = useRef(false);

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [reviews, setReviews] = useState<CloudCustomerReview[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [settingsForm, setSettingsForm] = useState<SiteSettings | null>(null);

  const [productSearch, setProductSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('All');

  // Category Modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [catItemName, setCatItemName] = useState('');
  const [catItemSlug, setCatItemSlug] = useState('');
  const [catItemSubtitle, setCatItemSubtitle] = useState('');
  const [catItemDesc, setCatItemDesc] = useState('');
  const [catItemImage, setCatItemImage] = useState('');
  const [catItemOrder, setCatItemOrder] = useState('1');

  // Product Editor Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSubtitle, setProdSubtitle] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('readymades');
  const [prodPrice, setProdPrice] = useState('2500');
  const [prodDiscountPrice, setProdDiscountPrice] = useState('');
  const [prodStock, setProdStock] = useState('15');
  const [prodFabric, setProdFabric] = useState('100% Egyptian Cotton');
  const [prodSizes, setProdSizes] = useState('S, M, L, XL, XXL');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodArtworkKey, setProdArtworkKey] = useState('');
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodNewArrival, setProdNewArrival] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Branch Form Modal
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchHours, setBranchHours] = useState('Sat – Thu: 10:00 AM – 9:30 PM');
  const [branchMapsUrl, setBranchMapsUrl] = useState('https://maps.google.com/?q=Jashore+Bangladesh');
  const [branchTailoring, setBranchTailoring] = useState(true);
  const [branchFlagship, setBranchFlagship] = useState(false);

  // Catalogue Form Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CatalogueItem | null>(null);
  const [catTitle, setCatTitle] = useState('');
  const [catCode, setCatCode] = useState('');
  const [catCategory, setCatCategory] = useState<'suiting' | 'shirting'>('suiting');
  const [catSeason, setCatSeason] = useState('Autumn / Winter 2026');
  const [catComposition, setCatComposition] = useState('100% Super 120s Merino Wool');
  const [catWeight, setCatWeight] = useState('260 GSM');
  const [catColor, setCatColor] = useState('#243142');
  const [catPattern, setCatPattern] = useState<CatalogueItem['patternType']>('twill');
  const [catRate, setCatRate] = useState('3500');
  const [catDesc, setCatDesc] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');

  // Promo form
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoDiscount, setNewPromoDiscount] = useState('15');
  const [newPromoMin, setNewPromoMin] = useState('1000');

  const [photoStudioSection, setPhotoStudioSection] = useState<
    'all' | 'pages' | 'faces' | 'categories' | 'catalog'
  >('all');
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({});

  const notify = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(''), 3500);
  };

  const updateTokenSession = useCallback((nextToken: string) => {
    setToken(nextToken);
    writeStoredAdminToken(nextToken);
  }, []);

  const refreshAuthStatus = useCallback(
    async (bearerOverride?: string) => {
      const activeToken = bearerOverride !== undefined ? bearerOverride : token;
      try {
        const res = await fetch('/api/admin/auth-status', {
          cache: 'no-store',
          headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
        });
        if (!isJsonResponse(res)) {
          setServerReachable(false);
          setAuthStatus((prev) => ({ ...prev, loaded: true }));
          return;
        }
        const data = await res.json();
        setServerReachable(true);
        if (activeToken && !data.authenticated) {
          updateTokenSession('');
        }
        setAuthStatus({
          loaded: true,
          authenticated: Boolean(data.authenticated),
          username: String(data.username || ''),
          isPermanent: Boolean(data.isPermanent),
          setupRequired: Boolean(data.setupRequired),
          envConfigured: Boolean(data.envConfigured),
        });
        if (data.authenticated && data.username) {
          setCredNewUsername((prev) => prev || String(data.username));
        }
      } catch {
        setServerReachable(false);
        setAuthStatus((prev) => ({ ...prev, loaded: true }));
      }
    },
    [token, updateTokenSession]
  );

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const markServerCloudSynced = useCallback(async (bearer: string) => {
    if (!bearer) return;
    try {
      const res = await fetch('/api/admin/mark-cloud-synced', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify({ syncedAt: new Date().toISOString() }),
      });
      if (res.ok) {
        const data = (await res.json()) as { cloudSyncedAt?: string };
        setCloudSyncedAt(data.cloudSyncedAt || new Date().toISOString());
        setHasUnsyncedLocalEdits(false);
      }
    } catch {
      // Ignore if static host
    }
  }, []);

  const loadAdminOverview = useCallback(
    async (bearer: string) => {
      if (!bearer) return;
      setLoadingData(true);
      try {
        const [expressOutcome, cloudOutcome, cloudReviewsOutcome] = await Promise.allSettled([
          (async () => {
            const res = await fetch('/api/admin/overview', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${bearer}` },
            });
            if (res.status === 401) {
              return { unauthorized: true as const };
            }
            if (!isJsonResponse(res) || !res.ok) return null;
            return await res.json();
          })(),
          loadCloudStorefront(),
          loadAllCloudReviewsForAdmin(),
        ]);

        const expressVal =
          expressOutcome.status === 'fulfilled' ? expressOutcome.value : null;
        if (expressVal && 'unauthorized' in expressVal && expressVal.unauthorized) {
          updateTokenSession('');
          void refreshAuthStatus('');
          return;
        }

        const cloudVal = cloudOutcome.status === 'fulfilled' ? cloudOutcome.value : null;
        const cloudRevs =
          cloudReviewsOutcome.status === 'fulfilled' ? cloudReviewsOutcome.value : [];

        const syncMeta = (expressVal?.syncMeta || {}) as Partial<StorefrontSyncMeta>;
        const localEditMs = syncMeta.localEditAt ? Date.parse(syncMeta.localEditAt) : 0;
        const cloudSettingsMs = cloudVal?.settingsUpdatedAtIso
          ? Date.parse(cloudVal.settingsUpdatedAtIso)
          : 0;
        const expressFresher = Boolean(
          syncMeta.hasUnsyncedLocalEdits &&
            localEditMs > 0 &&
            (!cloudSettingsMs || localEditMs > cloudSettingsMs + 15000)
        );
        const preferCloud = !expressFresher;

        if (syncMeta.cloudSyncedAt) {
          setCloudSyncedAt(syncMeta.cloudSyncedAt);
        }
        setHasUnsyncedLocalEdits(Boolean(syncMeta.hasUnsyncedLocalEdits));

        const resolvedSettings =
          preferCloud && cloudVal?.hasCloudSettings
            ? cloudVal.settings
            : expressVal?.settings ||
              (cloudVal?.hasCloudSettings ? cloudVal.settings : DEFAULT_STOREFRONT_SETTINGS);

        const resolvedCategories =
          preferCloud && cloudVal?.hasCloudCategories
            ? cloudVal.categories
            : expressVal?.categories?.length
              ? expressVal.categories
              : cloudVal?.hasCloudCategories
                ? cloudVal.categories
                : DEFAULT_CATEGORIES;

        const resolvedProducts =
          preferCloud && cloudVal?.hasCloudProducts
            ? cloudVal.products
            : expressVal?.products?.length
              ? expressVal.products
              : cloudVal?.hasCloudProducts
                ? cloudVal.products
                : DEFAULT_PRODUCTS;

        const resolvedBranches =
          preferCloud && cloudVal?.hasCloudBranches
            ? cloudVal.branches
            : expressVal?.branches?.length
              ? expressVal.branches
              : cloudVal?.hasCloudBranches
                ? cloudVal.branches
                : DEFAULT_BRANCHES;

        const resolvedCatalogue =
          preferCloud && cloudVal?.hasCloudCatalogue
            ? cloudVal.catalogue
            : expressVal?.catalogue?.length
              ? expressVal.catalogue
              : cloudVal?.hasCloudCatalogue
                ? cloudVal.catalogue
                : DEFAULT_CATALOGUE;

        const seenRevKeys = new Set<string>();
        const mergedReviews: CloudCustomerReview[] = [];
        const pushRev = (r: CloudCustomerReview) => {
          const key = `${r.customerName}::${r.title}::${r.comment}`;
          if (seenRevKeys.has(key)) return;
          seenRevKeys.add(key);
          mergedReviews.push(r);
        };
        cloudRevs.filter((r) => Boolean(r.firestoreDocId)).forEach(pushRev);
        (expressVal?.reviews || []).forEach(pushRev);
        cloudRevs.forEach(pushRev);

        setMetrics(
          expressVal?.metrics || {
            totalRevenue: 0,
            totalOrders: 0,
            pendingOrders: 0,
            tailoringOrders: 0,
            lowStockProducts: resolvedProducts.filter((p: Product) => p.stock <= 5),
            recentOrders: [],
            totalProducts: resolvedProducts.length,
            totalSubscribers: 0,
            unreadInquiries: 0,
            totalReviews: mergedReviews.length,
          }
        );
        setCategories(resolvedCategories);
        setProducts(resolvedProducts);
        setOrders(expressVal?.orders || []);
        setBranches(resolvedBranches);
        setCatalogue(resolvedCatalogue);
        setPromoCodes(expressVal?.promoCodes || []);
        setInquiries(expressVal?.inquiries || []);
        setReviews(mergedReviews);
        setSubscribers(expressVal?.subscribers || []);
        setSettingsForm(resolvedSettings);
      } finally {
        setLoadingData(false);
      }
    },
    [refreshAuthStatus, updateTokenSession]
  );

  const isAuthenticated = Boolean(token);

  useEffect(() => {
    if (!token) return;
    void loadAdminOverview(token);
  }, [token, loadAdminOverview]);

  const handlePublishAllToCloud = useCallback(
    async (silent = false) => {
      if (!cloudIsAdmin || !settingsForm) return false;
      setCloudSyncing(true);
      setCloudSyncError('');
      try {
        await publishEntireStorefrontToCloud({
          settings: settingsForm,
          categories,
          products,
          branches,
          catalogue,
          mediaOverrideMap: uploadedDataUrlCacheRef.current,
        });
        await markServerCloudSynced(token);
        onStorefrontDataChanged();
        if (!silent) {
          notify('All photos, logo, and storefront data saved to Global Cloud Database!');
        }
        return true;
      } catch (err) {
        const msg = extractReadableCloudError(err);
        setCloudSyncError(msg);
        if (!silent) notify(msg);
        return false;
      } finally {
        setCloudSyncing(false);
      }
    },
    [
      branches,
      catalogue,
      categories,
      cloudIsAdmin,
      markServerCloudSynced,
      onStorefrontDataChanged,
      products,
      settingsForm,
      token,
    ]
  );

  // One-time automatic reconciliation when authenticated Super Admin connects Cloud Owner session
  useEffect(() => {
    if (!isAuthenticated || !cloudIsAdmin || !settingsForm || autoCloudReconcileRef.current) {
      return;
    }
    autoCloudReconcileRef.current = true;
    void (async () => {
      try {
        const cloud = await loadCloudStorefront();
        const missingAnyCloudData =
          !cloud.hasCloudSettings ||
          !cloud.hasCloudCategories ||
          !cloud.hasCloudProducts ||
          !cloud.hasCloudBranches ||
          !cloud.hasCloudCatalogue;
        if (missingAnyCloudData || hasUnsyncedLocalEdits) {
          await handlePublishAllToCloud(true);
        }
      } catch {
        // User can manually trigger sync if offline
      }
    })();
  }, [isAuthenticated, cloudIsAdmin, settingsForm, hasUnsyncedLocalEdits, handlePublishAllToCloud]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const trimmedUser = usernameInput.trim();

    if (authStatus.setupRequired && !authStatus.envConfigured) {
      if (trimmedUser.length < 3 || !/^[a-zA-Z0-9._@-]+$/.test(trimmedUser)) {
        setAuthError(
          'Admin ID must be at least 3 characters (letters, numbers, dot, underscore, @, or hyphen).'
        );
        return;
      }
      if (passwordInput.length < 8) {
        setAuthError('Password must be at least 8 characters.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Password and Confirm Password do not match.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      const endpoint =
        authStatus.setupRequired && !authStatus.envConfigured
          ? '/api/admin/setup-claim'
          : '/api/admin/login';
      const bodyPayload =
        authStatus.setupRequired && !authStatus.envConfigured
          ? {
              username: trimmedUser,
              password: passwordInput,
              confirmPassword: confirmPasswordInput,
            }
          : {
              username: trimmedUser,
              password: passwordInput,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid Super Admin ID or Password.');
      } else {
        updateTokenSession(data.token);
        const activeUsername = String(data.username || trimmedUser);
        setAuthStatus({
          loaded: true,
          authenticated: true,
          username: activeUsername,
          isPermanent: Boolean(data.isPermanent),
          setupRequired: false,
          envConfigured: Boolean(data.envConfigured),
        });
        setCredNewUsername(activeUsername);
        setPasswordInput('');
        setConfirmPasswordInput('');
        setUsernameInput('');
      }
    } catch {
      setAuthError('Could not connect to server. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSavePermanentCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setCredError('');
    setCredSuccess('');

    const cleanUser = credNewUsername.trim();
    if (cleanUser.length < 3 || !/^[a-zA-Z0-9._@-]+$/.test(cleanUser)) {
      setCredError(
        'Admin ID must be at least 3 characters (letters, numbers, dot, underscore, @, or hyphen).'
      );
      return;
    }
    if (credNewPassword.length < 8) {
      setCredError('Permanent password must be at least 8 characters.');
      return;
    }
    if (credNewPassword !== credConfirmPassword) {
      setCredError('Permanent Password and Confirm Password do not match.');
      return;
    }

    setCredBusy(true);
    try {
      const res = await fetch('/api/admin/credentials', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: credCurrentPassword,
          newUsername: cleanUser,
          newPassword: credNewPassword,
          confirmPassword: credConfirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCredError(data.error || 'Could not update Super Admin credentials.');
      } else {
        updateTokenSession(data.token);
        setAuthStatus({
          loaded: true,
          authenticated: true,
          username: String(data.username || cleanUser),
          isPermanent: true,
          setupRequired: false,
          envConfigured: Boolean(data.envConfigured),
        });
        setCredCurrentPassword('');
        setCredNewUsername(String(data.username || cleanUser));
        setCredNewPassword('');
        setCredConfirmPassword('');
        setCredSuccess('Permanent Super Admin ID & Password updated.');
        notify('Permanent Super Admin ID & Password updated.');
      }
    } catch {
      setCredError('Network error while saving permanent credentials.');
    } finally {
      setCredBusy(false);
    }
  };

  const handleImageFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    onUploaded: (url: string) => void | Promise<void>
  ) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file || !token) return;
    setUploadingImage(true);
    try {
      const keepAlpha = file.type === 'image/png' || file.type === 'image/svg+xml';
      const compressedDataUrl = await compressDataUrlForFirestore(file, 260000, keepAlpha);

      let resolvedUrl = compressedDataUrl;
      try {
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ dataUrl: compressedDataUrl }),
        });
        if (isJsonResponse(res)) {
          const data = await res.json().catch(() => ({}));
          if (data?.url) {
            uploadedDataUrlCacheRef.current[String(data.url)] = compressedDataUrl;
            resolvedUrl = String(data.url);
          }
        }
      } catch {
        // Static/serverless hosts fall back cleanly to compressedDataUrl stored directly in Cloud DB
      }

      await onUploaded(resolvedUrl);
      notify(
        cloudIsAdmin
          ? 'Photo uploaded & synced to Global Cloud Database!'
          : 'Photo prepared. Click "Connect Global Cloud Database" above to save globally.'
      );
    } catch {
      notify('Could not process image file.');
    } finally {
      inputEl.value = '';
      setUploadingImage(false);
    }
  };

  const syncSettingsToCloud = async (
    nextSettings: SiteSettings,
    successMessage: string
  ) => {
    if (cloudIsAdmin) {
      setCloudSyncing(true);
      setCloudSyncError('');
      try {
        await saveCloudSettings(nextSettings, uploadedDataUrlCacheRef.current);
        await markServerCloudSynced(token);
      } catch (err) {
        const msg = extractReadableCloudError(err);
        setCloudSyncError(msg);
        notify(`Saved locally, but Cloud sync failed: ${msg}`);
        return;
      } finally {
        setCloudSyncing(false);
      }
    } else {
      setHasUnsyncedLocalEdits(true);
    }
    notify(
      cloudIsAdmin
        ? successMessage
        : `${successMessage} (Connect Cloud Database to make visible on all browsers)`
    );
  };

  const persistSettingsUpdate = async (
    updater: (current: SiteSettings) => SiteSettings,
    successMessage = 'Website photo updated & published live.'
  ) => {
    if (!settingsForm || !token) return;
    const nextSettings = updater(settingsForm);
    setSettingsForm(nextSettings);

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(nextSettings),
      });
      const savedSettings = res.ok ? ((await res.json()) as SiteSettings) : nextSettings;
      await syncSettingsToCloud(savedSettings, successMessage);
      await loadAdminOverview(token);
      onStorefrontDataChanged();
    } catch {
      if (cloudIsAdmin) {
        await syncSettingsToCloud(nextSettings, successMessage);
        onStorefrontDataChanged();
      } else {
        notify('Could not publish photo update.');
      }
    }
  };

  const quickSaveCategoryPhoto = async (cat: CategoryItem, imageUrl: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ imageUrl }),
      });
      const savedCat = res.ok
        ? ((await res.json()) as CategoryItem)
        : { ...cat, imageUrl };
      if (cloudIsAdmin) {
        await saveCloudCategory(
          savedCat,
          categories,
          true,
          uploadedDataUrlCacheRef.current
        );
        await markServerCloudSynced(token);
      } else {
        setHasUnsyncedLocalEdits(true);
      }
      await loadAdminOverview(token);
      onStorefrontDataChanged();
      notify(`${cat.name} category photo updated live.`);
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not update category photo.');
    }
  };

  const quickSaveProductPhoto = async (product: Product, imageUrl: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ imageUrl }),
      });
      const savedProd = res.ok
        ? ((await res.json()) as Product)
        : { ...product, imageUrl };
      if (cloudIsAdmin) {
        await saveCloudProduct(
          savedProd,
          products,
          true,
          uploadedDataUrlCacheRef.current
        );
        await markServerCloudSynced(token);
      } else {
        setHasUnsyncedLocalEdits(true);
      }
      await loadAdminOverview(token);
      onStorefrontDataChanged();
      notify(`${product.name} photo updated live.`);
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not update product photo.');
    }
  };

  const quickSaveCataloguePhoto = async (item: CatalogueItem, imageUrl: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/catalogue/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ imageUrl }),
      });
      const savedItem = res.ok
        ? ((await res.json()) as CatalogueItem)
        : { ...item, imageUrl };
      if (cloudIsAdmin) {
        await saveCloudCatalogueItem(
          savedItem,
          catalogue,
          true,
          uploadedDataUrlCacheRef.current
        );
        await markServerCloudSynced(token);
      } else {
        setHasUnsyncedLocalEdits(true);
      }
      await loadAdminOverview(token);
      onStorefrontDataChanged();
      notify(`${item.title} lookbook photo updated live.`);
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not update lookbook photo.');
    }
  };

  // Category CRUD
  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const payload = {
      name: catItemName,
      slug: catItemSlug || catItemName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      subtitle: catItemSubtitle,
      description: catItemDesc,
      imageUrl: catItemImage,
      displayOrder: Number(catItemOrder || 0),
    };

    const url = editingCategory
      ? `/api/admin/categories/${editingCategory.id}`
      : '/api/admin/categories';
    const method = editingCategory ? 'PUT' : 'POST';
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const savedCat = (await res.json()) as CategoryItem;
        if (cloudIsAdmin) {
          await saveCloudCategory(
            savedCat,
            categories,
            true,
            uploadedDataUrlCacheRef.current
          );
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        setCategoryModalOpen(false);
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify(editingCategory ? 'Category updated live.' : 'Category created live.');
      } else {
        const err = await res.json();
        notify(err.error || 'Could not save category.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not save category.');
    }
  };

  const openNewCategoryModal = () => {
    setEditingCategory(null);
    setCatItemName('');
    setCatItemSlug('');
    setCatItemSubtitle('');
    setCatItemDesc('');
    setCatItemImage('');
    setCatItemOrder(String(categories.length + 1));
    setCategoryModalOpen(true);
  };

  const handleDeleteCategory = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/categories/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        if (cloudIsAdmin) {
          await deleteCloudCategory(id);
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify('Category deleted.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not delete category.');
    }
  };

  // Product CRUD
  const openNewProductModal = () => {
    setEditingProduct(null);
    setProdName('');
    setProdSubtitle('');
    setProdSku(`MCS-${Math.floor(1000 + Math.random() * 8999)}`);
    setProdCategory(categories[0]?.slug || 'suiting');
    setProdPrice('2500');
    setProdDiscountPrice('');
    setProdStock('15');
    setProdFabric('100% Egyptian Cotton');
    setProdSizes('S, M, L, XL, XXL');
    setProdDesc('');
    setProdImageUrl('');
    setProdArtworkKey('');
    setProdFeatured(false);
    setProdNewArrival(true);
    setProductModalOpen(true);
  };

  const openEditProductModal = (p: Product) => {
    setEditingProduct(p);
    setProdName(p.name);
    setProdSubtitle(p.subtitle);
    setProdSku(p.sku);
    setProdCategory(p.category);
    setProdPrice(String(p.price));
    setProdDiscountPrice(p.discountPrice ? String(p.discountPrice) : '');
    setProdStock(String(p.stock));
    setProdFabric(p.fabricType);
    setProdSizes(p.sizes.join(', '));
    setProdDesc(p.description);
    setProdImageUrl(p.imageUrl);
    setProdArtworkKey(p.artworkKey);
    setProdFeatured(p.isFeatured);
    setProdNewArrival(p.isNewArrival);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const payload = {
      name: prodName,
      subtitle: prodSubtitle,
      sku: prodSku,
      category: prodCategory,
      price: Number(prodPrice),
      discountPrice: prodDiscountPrice ? Number(prodDiscountPrice) : null,
      stock: Number(prodStock),
      fabricType: prodFabric,
      sizes: prodSizes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      description: prodDesc,
      imageUrl: prodImageUrl,
      artworkKey: prodArtworkKey,
      isFeatured: prodFeatured,
      isNewArrival: prodNewArrival,
    };

    const url = editingProduct
      ? `/api/admin/products/${editingProduct.id}`
      : '/api/admin/products';
    const method = editingProduct ? 'PUT' : 'POST';
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const savedProd = (await res.json()) as Product;
        if (cloudIsAdmin) {
          await saveCloudProduct(
            savedProd,
            products,
            true,
            uploadedDataUrlCacheRef.current
          );
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        setProductModalOpen(false);
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify(editingProduct ? 'Product updated live.' : 'Product added live.');
      } else {
        const err = await res.json();
        notify(err.error || 'Could not save product.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not save product.');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        if (cloudIsAdmin) {
          await deleteCloudProduct(id);
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify('Product removed.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not remove product.');
    }
  };

  const handleOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    if (!token) return;
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadAdminOverview(token);
      notify(`Order updated to ${status}.`);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settingsForm || !token) return;
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settingsForm),
      });
      if (res.ok) {
        const saved = (await res.json()) as SiteSettings;
        await syncSettingsToCloud(
          saved,
          'Storefront logo, history, and all settings published live.'
        );
        await loadAdminOverview(token);
        onStorefrontDataChanged();
      } else {
        notify('Failed to save settings.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Failed to save settings.');
    }
  };

  const handleSaveBranch = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const payload = {
      name: branchName,
      city: branchCity,
      address: branchAddress,
      phone: branchPhone,
      hours: branchHours,
      mapsUrl: branchMapsUrl,
      hasTailoring: branchTailoring,
      isFlagship: branchFlagship,
    };
    const url = editingBranch ? `/api/admin/branches/${editingBranch.id}` : '/api/admin/branches';
    const method = editingBranch ? 'PUT' : 'POST';
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const savedBranch = (await res.json()) as Branch;
        if (cloudIsAdmin) {
          await saveCloudBranch(savedBranch, branches, true);
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        setBranchModalOpen(false);
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify(editingBranch ? 'Branch updated live.' : 'Branch added live.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not save branch.');
    }
  };

  const handleDeleteBranch = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/branches/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        if (cloudIsAdmin) {
          await deleteCloudBranch(id);
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify('Branch deleted.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not delete branch.');
    }
  };

  const handleSaveCatalogueItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const payload = {
      title: catTitle,
      code: catCode,
      category: catCategory,
      season: catSeason,
      composition: catComposition,
      weightGsm: catWeight,
      colorHex: catColor,
      patternType: catPattern,
      pricePerMeter: Number(catRate),
      description: catDesc,
      imageUrl: catImageUrl,
    };
    const url = editingCat ? `/api/admin/catalogue/${editingCat.id}` : '/api/admin/catalogue';
    const method = editingCat ? 'PUT' : 'POST';
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const savedItem = (await res.json()) as CatalogueItem;
        if (cloudIsAdmin) {
          await saveCloudCatalogueItem(
            savedItem,
            catalogue,
            true,
            uploadedDataUrlCacheRef.current
          );
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        setCatModalOpen(false);
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify(editingCat ? 'Catalogue fabric updated live.' : 'Catalogue fabric added live.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not save catalogue item.');
    }
  };

  const handleDeleteCatalogue = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/catalogue/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        if (cloudIsAdmin) {
          await deleteCloudCatalogueItem(id);
          await markServerCloudSynced(token);
        } else {
          setHasUnsyncedLocalEdits(true);
        }
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify('Catalogue item deleted.');
      }
    } catch (err) {
      const msg = extractReadableCloudError(err);
      setCloudSyncError(msg);
      notify(msg || 'Could not delete catalogue item.');
    }
  };

  const handleCreatePromo = async (e: FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/promos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        code: newPromoCode,
        discountPercent: Number(newPromoDiscount),
        minOrderAmount: Number(newPromoMin),
      }),
    });
    if (res.ok) {
      setNewPromoCode('');
      await loadAdminOverview(token);
      notify('Promo code created.');
    } else {
      const err = await res.json();
      notify(err.error || 'Could not create promo.');
    }
  };

  const handleTogglePromo = async (id: number, active: boolean) => {
    const res = await fetch(`/api/admin/promos/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ active }),
    });
    if (res.ok) {
      await loadAdminOverview(token);
    }
  };

  const handleDeletePromo = async (id: number) => {
    const res = await fetch(`/api/admin/promos/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await loadAdminOverview(token);
    }
  };

  const handleInquiryStatus = async (id: number, status: 'New' | 'Resolved') => {
    const res = await fetch(`/api/admin/inquiries/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadAdminOverview(token);
    }
  };

  const handleToggleReview = async (rev: CloudCustomerReview, isPublished: boolean) => {
    if (!token) return;
    if (rev.id < 10000) {
      await fetch(`/api/admin/reviews/${rev.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isPublished }),
      });
    }
    if (rev.firestoreDocId && cloudIsAdmin) {
      await moderateCloudReview(rev.firestoreDocId, isPublished);
    }
    await loadAdminOverview(token);
    onStorefrontDataChanged();
  };

  const handleDeleteReview = async (rev: CloudCustomerReview) => {
    if (!token) return;
    if (rev.id < 10000) {
      await fetch(`/api/admin/reviews/${rev.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
    if (rev.firestoreDocId && cloudIsAdmin) {
      await deleteCloudReview(rev.firestoreDocId);
    }
    await loadAdminOverview(token);
    onStorefrontDataChanged();
    notify('Review removed.');
  };

  // Auth Gate Screen (Super Admin Only — No Demo Credentials, No Public Sign-Up)
  if (!isAuthenticated) {
    const isInitialSetup = authStatus.setupRequired && !authStatus.envConfigured;
    return (
      <main className="min-h-[82vh] bg-[#F8F9FA] flex items-center justify-center p-4">
        <div className="bg-white border border-neutral-200 max-w-md w-full p-8 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6C757D] hover:text-[#1E1E24]"
            >
              <ArrowLeft className="w-4 h-4" /> Storefront
            </button>
            <Lock className="w-5 h-5 text-[#8B1E24]" />
          </div>

          {!authStatus.loaded ? (
            <p className="text-sm text-[#6C757D] py-6">Loading Super Admin login...</p>
          ) : !serverReachable ? (
            <div className="p-4 bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2">
              <p className="font-bold">Admin server is currently unreachable.</p>
              <p>Please ensure the Node.js server is running and reload this page.</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8B1E24]">
                  Modern Cloth Store
                </p>
                <h1 className="font-serif text-2xl font-semibold text-[#1E1E24] mt-1">
                  {isInitialSetup ? 'Set Permanent Super Admin Login' : 'Super Admin Login'}
                </h1>
                <p className="text-xs text-[#6C757D] mt-1.5 leading-relaxed">
                  {isInitialSetup
                    ? 'Configure your permanent Super Admin ID and Password once. After saving, only these credentials can unlock Super Admin.'
                    : 'Sign in with your permanent Super Admin ID and Password.'}
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                {authError && (
                  <p className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {authError}
                  </p>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                    Super Admin ID
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Enter Super Admin ID"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={isInitialSetup ? 8 : undefined}
                    autoComplete={isInitialSetup ? 'new-password' : 'current-password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter Super Admin Password"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                  />
                </div>

                {isInitialSetup && (
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Re-enter Permanent Password"
                      className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors disabled:opacity-60"
                >
                  {authBusy
                    ? isInitialSetup
                      ? 'Saving & Signing In...'
                      : 'Signing In...'
                    : isInitialSetup
                      ? 'Save Permanent ID & Log In'
                      : 'Log In to Super Admin'}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Categories & Products', icon: Package },
    { id: 'cms', label: 'Super Admin Settings', icon: Sliders },
    { id: 'promos-inbox', label: 'Reviews & Inbox', icon: Inbox },
    { id: 'branches-catalogue', label: 'Branches & Lookbook', icon: Building2 },
    { id: 'orders', label: 'Orders & Tailoring', icon: ShoppingCart },
  ];

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(productSearch.toLowerCase())
  );

  const filteredOrders = orders.filter((o) =>
    orderStatusFilter === 'All' ? true : o.status === orderStatusFilter
  );

  const renderCategoryManager = () => (
    <div className="bg-white border border-neutral-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24]">
            Product Categories ({categories.length})
          </h3>
          <p className="text-xs text-[#6C757D] mt-0.5">
            Create and manage categories shown in the header Category menu, homepage grid, and
            product filters.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewCategoryModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-wider"
        >
          <Plus className="w-3.5 h-3.5" /> Create Category
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="border border-neutral-200 bg-[#F8F9FA] p-3.5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              {cat.imageUrl ? (
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="w-12 h-14 object-cover border border-neutral-200 shrink-0"
                />
              ) : (
                <div className="w-12 h-14 bg-neutral-200 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#1E1E24] truncate">{cat.name}</p>
                <p className="text-[11px] font-mono text-[#6C757D]">/{cat.slug}</p>
                <p className="text-[11px] text-[#6C757D] line-clamp-2 mt-0.5">{cat.subtitle}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => {
                  setEditingCategory(cat);
                  setCatItemName(cat.name);
                  setCatItemSlug(cat.slug);
                  setCatItemSubtitle(cat.subtitle);
                  setCatItemDesc(cat.description);
                  setCatItemImage(cat.imageUrl);
                  setCatItemOrder(String(cat.displayOrder));
                  setCategoryModalOpen(true);
                }}
                className="text-xs font-semibold text-[#1E1E24] hover:text-[#8B1E24]"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCategory(cat.id)}
                className="text-xs text-[#6C757D] hover:text-[#8B1E24]"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-[250px] bg-[#1E1E24] text-white shrink-0 flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-neutral-800">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400">
              Super Admin Console
            </p>
            <h2 className="text-sm font-bold tracking-wide text-white mt-1">
              Modern Cloth Store
            </h2>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#8B1E24] text-white'
                      : 'text-neutral-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-neutral-800 flex lg:flex-col gap-2">
          <button
            type="button"
            onClick={onExitAdmin}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 border border-neutral-700 text-xs font-semibold text-neutral-200 hover:text-white hover:border-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Storefront</span>
          </button>
          <button
            type="button"
            onClick={() => {
              updateTokenSession('');
              void refreshAuthStatus('');
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 bg-neutral-800 text-xs font-semibold text-neutral-300 hover:text-white"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-neutral-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#6C757D] flex items-center gap-2">
            <span>Admin</span>
            <span>/</span>
            <span className="font-semibold text-[#1E1E24]">
              {navItems.find((i) => i.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {statusBanner && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                <Check className="w-3.5 h-3.5" />
                <span>{statusBanner}</span>
              </div>
            )}

            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
              <ShieldCheck className="w-3.5 h-3.5" />
              Super Admin: {authStatus.username}
            </span>
          </div>
        </header>

        <div className="p-6 lg:p-8 flex-1 space-y-6">
          {/* Global Cloud Firestore Sync Panel (Visible only inside authenticated Super Admin Console) */}
          <div
            className={`p-4 border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
              cloudIsAdmin
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-amber-50 border-amber-300'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p
                  className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${
                    cloudIsAdmin ? 'text-emerald-900' : 'text-amber-950'
                  }`}
                >
                  {cloudIsAdmin ? (
                    <Cloud className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <CloudOff className="w-4 h-4 text-[#8B1E24]" />
                  )}
                  <span>
                    {cloudIsAdmin
                      ? `Global Cloud Database Connected (${cloudUser?.email})`
                      : 'Connect Global Cloud Database to Save Photos Across All Browsers & Public URL'}
                  </span>
                </p>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                    cloudConnection?.connected
                      ? 'bg-white border-emerald-300 text-emerald-800'
                      : cloudConnection === null
                        ? 'bg-white border-neutral-300 text-[#6C757D]'
                        : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  {cloudCheckingConnection
                    ? 'Checking Cloud DB...'
                    : cloudConnection?.connected
                      ? `Cloud Reachable · ${cloudConnection.projectId}`
                      : cloudConnection === null
                        ? 'Cloud Status Pending'
                        : 'Cloud Unreachable'}
                </span>
              </div>

              <p className="text-xs text-[#6C757D] leading-relaxed">
                {cloudIsAdmin
                  ? `Every logo, homepage photo, face photo, category banner, and product image saves permanently to Firestore (${
                      cloudConnection?.databaseId || 'primary'
                    }) and serves everywhere.${
                      cloudSyncedAt ? ` Last cloud sync: ${formatShortDate(cloudSyncedAt)}.` : ''
                    }`
                  : 'Right now edits save only on this local server instance. Connect your authorized owner account (joydutta398878@gmail.com) once so uploaded photos and logo show in every browser, incognito window, and public website link.'}
              </p>
              {cloudUser && !cloudIsAdmin && (
                <p className="text-xs font-semibold text-rose-700">
                  Signed in as {cloudUser.email} — please connect using the authorized owner email
                  (joydutta398878@gmail.com).
                </p>
              )}
              {(cloudAuthError || cloudSyncError || cloudConnection?.error) && (
                <p className="text-xs text-rose-700 font-medium">
                  {cloudSyncError || cloudAuthError || cloudConnection?.error}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {cloudIsAdmin ? (
                <>
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => void handlePublishAllToCloud(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                    <span>
                      {cloudSyncing ? 'Syncing to Cloud...' : 'Sync All Photos & Data to Cloud DB'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={loadingData}
                    onClick={() => {
                      void (async () => {
                        await loadAdminOverview(token);
                        onStorefrontDataChanged();
                        notify('Pulled latest storefront & photos from Cloud Database.');
                      })();
                    }}
                    className="px-3 py-2 bg-white border border-neutral-300 text-xs font-semibold text-[#1E1E24] hover:bg-neutral-50 disabled:opacity-60"
                  >
                    Pull Latest
                  </button>
                  <button
                    type="button"
                    disabled={cloudCheckingConnection}
                    onClick={() => {
                      void verifyCloudConnection().then((status) => {
                        notify(
                          status.connected
                            ? `Cloud Database online (${status.projectId}).`
                            : `Cloud DB check failed: ${status.error || 'Offline'}`
                        );
                      });
                    }}
                    className="px-3 py-2 bg-white border border-neutral-300 text-xs font-semibold text-[#6C757D] hover:text-[#1E1E24] disabled:opacity-60"
                  >
                    Verify DB
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      autoCloudReconcileRef.current = false;
                      void disconnectCloudOwner();
                    }}
                    className="px-3 py-2 bg-white border border-neutral-300 text-xs font-semibold text-[#6C757D] hover:text-[#1E1E24]"
                  >
                    Disconnect
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={cloudAuthBusy}
                    onClick={() => {
                      void (async () => {
                        clearCloudAuthError();
                        setCloudSyncError('');
                        autoCloudReconcileRef.current = false;
                        const connectedUser = await connectCloudOwner();
                        const status = await verifyCloudConnection();
                        if (
                          connectedUser?.emailVerified &&
                          connectedUser.email?.toLowerCase() === 'joydutta398878@gmail.com'
                        ) {
                          await loadAdminOverview(token);
                          notify(
                            status.connected
                              ? 'Connected to Global Cloud Database!'
                              : 'Owner authenticated; retrying Cloud Database connection.'
                          );
                        }
                      })();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-60"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>
                      {cloudAuthBusy ? 'Connecting...' : 'Connect Global Cloud Database'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={cloudCheckingConnection}
                    onClick={() => {
                      void verifyCloudConnection().then((status) => {
                        notify(
                          status.connected
                            ? `Cloud Database online (${status.projectId}).`
                            : `Cloud DB offline: ${status.error || 'Unreachable'}`
                        );
                      });
                    }}
                    className="px-3 py-2.5 bg-white border border-amber-300 text-xs font-semibold text-amber-950 hover:bg-amber-100/60 disabled:opacity-60"
                  >
                    {cloudCheckingConnection ? 'Checking...' : 'Check Connection'}
                  </button>
                </>
              )}
            </div>
          </div>

          {loadingData && !metrics ? (
            <p className="text-sm text-[#6C757D]">Loading store data...</p>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && metrics && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-neutral-200 p-5 flex flex-col justify-between">
                      <div>
                        <span className="text-xs font-medium text-[#6C757D]">
                          Product Categories &amp; Items
                        </span>
                        <p className="text-2xl font-bold text-[#1E1E24] tabular-nums mt-1">
                          {categories.length} / {metrics.totalProducts}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <span className="text-[11px] text-[#6C757D]">
                          Categories · Catalog items
                        </span>
                        <button
                          type="button"
                          onClick={openNewCategoryModal}
                          className="text-[11px] font-bold uppercase tracking-wider text-[#8B1E24] hover:underline"
                        >
                          + New Category
                        </button>
                      </div>
                    </div>
                    <div className="bg-white border border-neutral-200 p-5">
                      <span className="text-xs font-medium text-[#6C757D]">Customer Reviews</span>
                      <p className="text-2xl font-bold text-[#8B1E24] tabular-nums mt-1">
                        {metrics.totalReviews}
                      </p>
                      <span className="text-[11px] text-[#6C757D] mt-1 block">
                        Submitted patron impressions
                      </span>
                    </div>
                    <div className="bg-white border border-neutral-200 p-5">
                      <span className="text-xs font-medium text-[#6C757D]">
                        Inquiries &amp; Subscribers
                      </span>
                      <p className="text-2xl font-bold text-[#1E1E24] tabular-nums mt-1">
                        {metrics.unreadInquiries} / {metrics.totalSubscribers}
                      </p>
                      <span className="text-[11px] text-[#6C757D] mt-1 block">
                        New inquiries · Newsletter signups
                      </span>
                    </div>
                    <div className="bg-white border border-neutral-200 p-5 flex flex-col justify-between">
                      <div>
                        <span className="text-xs font-medium text-[#6C757D]">Low Stock Items</span>
                        <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
                          {metrics.lowStockProducts.length}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <span className="text-[11px] text-[#6C757D]">
                          {settingsForm?.showcaseOnlyMode
                            ? 'Showcase Mode'
                            : `${formatBDT(metrics.totalRevenue)} Revenue`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoStudioSection('all');
                            setActiveTab('cms');
                          }}
                          className="text-[11px] font-bold uppercase tracking-wider text-[#8B1E24] hover:underline"
                        >
                          Edit All Photos →
                        </button>
                      </div>
                    </div>
                  </div>

                  {metrics.lowStockProducts.length > 0 && (
                    <div className="bg-white border border-neutral-200">
                      <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                          <h3 className="text-sm font-bold text-[#1E1E24]">
                            Low Stock Inventory (&le; 5 units)
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('products')}
                          className="text-xs font-semibold text-[#8B1E24] hover:underline"
                        >
                          Manage Products
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F8F9FA] text-[#6C757D] uppercase border-b border-neutral-200">
                            <tr>
                              <th className="px-5 py-3">SKU</th>
                              <th className="px-5 py-3">Product</th>
                              <th className="px-5 py-3">Category</th>
                              <th className="px-5 py-3 text-right">Stock</th>
                              <th className="px-5 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-200">
                            {metrics.lowStockProducts.map((p) => (
                              <tr key={p.id} className="hover:bg-[#F8F9FA]">
                                <td className="px-5 py-3 font-mono">{p.sku}</td>
                                <td className="px-5 py-3 font-semibold text-[#1E1E24]">{p.name}</td>
                                <td className="px-5 py-3">
                                  {formatCategoryLabel(p.category, categories)}
                                </td>
                                <td className="px-5 py-3 text-right font-mono font-bold text-[#8B1E24] tabular-nums">
                                  {p.stock}
                                </td>
                                <td className="px-5 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => openEditProductModal(p)}
                                    className="text-[#8B1E24] font-semibold hover:underline"
                                  >
                                    Update
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Recent Reviews Snapshot */}
                  <div className="bg-white border border-neutral-200">
                    <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#1E1E24]">Recent Customer Reviews</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('promos-inbox')}
                        className="text-xs font-semibold text-[#8B1E24] hover:underline"
                      >
                        Moderate Reviews
                      </button>
                    </div>
                    <div className="divide-y divide-neutral-200">
                      {reviews.slice(0, 4).map((r) => (
                        <div key={r.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs">
                          <div>
                            <span className="font-bold text-[#1E1E24]">{r.title}</span>
                            <span className="text-[#6C757D] ml-2">
                              — {r.customerName} ({r.customerCity})
                            </span>
                          </div>
                          <span className="font-mono font-bold text-[#8B1E24] shrink-0">
                            {r.rating} / 5 ★
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CATEGORIES & PRODUCTS */}
              {activeTab === 'products' && (
                <div className="space-y-8">
                  {renderCategoryManager()}

                  {/* Products Table */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <input
                        type="search"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="Filter by product name or SKU..."
                        className="px-3.5 py-2 bg-white border border-neutral-300 text-xs w-full sm:max-w-xs focus:outline-none focus:border-[#8B1E24]"
                      />
                      <button
                        type="button"
                        onClick={openNewProductModal}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-wider shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add New Product</span>
                      </button>
                    </div>

                    <div className="bg-white border border-neutral-200 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8F9FA] text-[#6C757D] uppercase border-b border-neutral-200">
                          <tr>
                            <th className="px-4 py-3">Item</th>
                            <th className="px-4 py-3">SKU</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3 text-right">Rate</th>
                            <th className="px-4 py-3 text-right">Stock</th>
                            <th className="px-4 py-3">Flags</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200">
                          {filteredProducts.map((p) => (
                            <tr key={p.id} className="hover:bg-[#F8F9FA]">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="w-11 h-9 bg-[#F3F4F6] border border-neutral-200 overflow-hidden shrink-0">
                                    <ProductVisual
                                      imageUrl={p.imageUrl}
                                      artworkKey={p.artworkKey}
                                      name={p.name}
                                    />
                                  </div>
                                  <div>
                                    <span className="font-semibold text-[#1E1E24] block">
                                      {p.name}
                                    </span>
                                    <span className="text-[11px] text-[#6C757D]">{p.subtitle}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono">{p.sku}</td>
                              <td className="px-4 py-3">
                                {formatCategoryLabel(p.category, categories)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">
                                {p.discountPrice ? (
                                  <>
                                    <span className="font-bold text-[#8B1E24]">
                                      {formatBDT(p.discountPrice)}
                                    </span>
                                    <span className="block text-[10px] line-through text-[#6C757D]">
                                      {formatBDT(p.price)}
                                    </span>
                                  </>
                                ) : (
                                  <span className="font-semibold">{formatBDT(p.price)}</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                                {p.stock}
                              </td>
                              <td className="px-4 py-3 text-[11px] text-[#6C757D]">
                                {[
                                  p.isFeatured ? 'Featured' : null,
                                  p.isNewArrival ? 'New Arrival' : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || 'Standard'}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditProductModal(p)}
                                    aria-label={`Edit ${p.name}`}
                                    className="p-1.5 text-[#1E1E24] hover:text-[#8B1E24]"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProduct(p.id)}
                                    aria-label={`Delete ${p.name}`}
                                    className="p-1.5 text-[#6C757D] hover:text-[#8B1E24]"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SUPER ADMIN SETTINGS */}
              {activeTab === 'cms' && settingsForm && (
                <div className="space-y-6 max-w-5xl">
                  {/* SUPER ADMIN CREDENTIALS SETUP (PERMANENT USER ID & PASSWORD) */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8B1E24] flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5" /> Super Admin Account Security
                        </p>
                        <h3 className="text-base font-bold text-[#1E1E24] mt-0.5">
                          {authStatus.envConfigured
                            ? 'Permanent Super Admin Credentials (Server Environment Active)'
                            : 'Permanent Super Admin ID & Password'}
                        </h3>
                        <p className="text-xs text-[#6C757D] mt-0.5">
                          {authStatus.envConfigured
                            ? `Active Super Admin ID: ${authStatus.username}. Managed by server Secrets / environment variables.`
                            : `Active Permanent Super Admin ID: ${authStatus.username}.`}
                        </p>
                      </div>
                      <span className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider border bg-emerald-50 border-emerald-200 text-emerald-800">
                        {authStatus.envConfigured ? 'Managed via Secrets' : 'Permanent ID Active'}
                      </span>
                    </div>

                    {authStatus.envConfigured ? (
                      <p className="p-3 bg-[#F8F9FA] border border-neutral-200 text-xs text-[#6C757D] leading-relaxed">
                        Your Super Admin login is enforced directly by server environment variables
                        (<code>ADMIN_USERNAME</code> and <code>ADMIN_PASSWORD</code>). Update them
                        in AI Studio Secrets or Hostinger hPanel if you ever need to change them.
                      </p>
                    ) : (
                      <>
                        {credError && (
                          <p className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                            {credError}
                          </p>
                        )}
                        {credSuccess && (
                          <p className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                            {credSuccess}
                          </p>
                        )}

                        <form
                          onSubmit={handleSavePermanentCredentials}
                          className="grid grid-cols-1 md:grid-cols-2 gap-4"
                        >
                          <div className="md:col-span-2">
                            <label className="block text-xs font-semibold mb-1">
                              Current Password
                            </label>
                            <input
                              type="password"
                              required
                              autoComplete="current-password"
                              value={credCurrentPassword}
                              onChange={(e) => setCredCurrentPassword(e.target.value)}
                              placeholder="Verify current permanent password"
                              className="w-full md:max-w-md px-3 py-2 border border-neutral-300 text-sm"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className="block text-xs font-semibold mb-1">
                              Permanent Super Admin ID
                            </label>
                            <input
                              type="text"
                              required
                              minLength={3}
                              maxLength={64}
                              autoComplete="username"
                              value={credNewUsername}
                              onChange={(e) => setCredNewUsername(e.target.value)}
                              placeholder="Enter permanent Super Admin ID"
                              className="w-full md:max-w-md px-3 py-2 border border-neutral-300 text-sm"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold mb-1">
                              New Permanent Password
                            </label>
                            <input
                              type="password"
                              required
                              minLength={8}
                              autoComplete="new-password"
                              value={credNewPassword}
                              onChange={(e) => setCredNewPassword(e.target.value)}
                              placeholder="Minimum 8 characters"
                              className="w-full px-3 py-2 border border-neutral-300 text-sm"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold mb-1">
                              Confirm Permanent Password
                            </label>
                            <input
                              type="password"
                              required
                              minLength={8}
                              autoComplete="new-password"
                              value={credConfirmPassword}
                              onChange={(e) => setCredConfirmPassword(e.target.value)}
                              placeholder="Re-enter permanent password"
                              className="w-full px-3 py-2 border border-neutral-300 text-sm"
                            />
                          </div>

                          <div className="md:col-span-2 pt-1">
                            <button
                              type="submit"
                              disabled={credBusy}
                              className="px-6 py-2.5 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors disabled:opacity-60"
                            >
                              {credBusy
                                ? 'Saving Credentials...'
                                : 'Update Permanent ID & Password'}
                            </button>
                          </div>
                        </form>
                      </>
                    )}
                  </div>

                  {/* UNIFIED ALL-WEBSITE PHOTOS STUDIO */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 pb-4">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8B1E24] flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5" /> Website Photos Manager
                        </p>
                        <h3 className="text-base font-bold text-[#1E1E24] mt-0.5">
                          Change Any Photo Across the Entire Website
                        </h3>
                        <p className="text-xs text-[#6C757D] mt-0.5">
                          Upload from your device (auto-resized), paste a URL, or pick a studio preset.
                          Every photo change publishes live immediately.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All Website Photos' },
                          { id: 'pages', label: 'Pages, Logo & Banners' },
                          { id: 'faces', label: 'Face Photos (About Page)' },
                          { id: 'categories', label: 'Category & Category Page' },
                          { id: 'catalog', label: 'Products & Lookbook' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPhotoStudioSection(tab.id)}
                          className={`px-3.5 py-2 text-xs font-semibold border transition-colors ${
                            photoStudioSection === tab.id
                              ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                              : 'bg-[#F8F9FA] text-[#1E1E24] border-neutral-300 hover:border-[#8B1E24]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* 1. PAGES, LOGO & SECTION BANNERS */}
                    {(photoStudioSection === 'all' || photoStudioSection === 'pages') && (
                      <div className="space-y-3 pt-2">
                        <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24] flex items-center gap-2">
                          <ImageIcon className="w-4 h-4 text-[#8B1E24]" />
                          Pages, Logo &amp; Showroom Banners
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {(
                            [
                              {
                                key: 'logoUrl' as const,
                                title: 'Website Header Logo',
                                hint: 'Shown in top navigation bar (auto-fits size)',
                                contain: true,
                              },
                              {
                                key: 'heroImageUrl' as const,
                                title: 'Homepage Hero Photo',
                                hint: 'Main welcome banner on the Home page',
                              },
                              {
                                key: 'saleImageUrl' as const,
                                title: 'Homepage "Our Legacy" Photo',
                                hint: '1983 heritage showroom feature on Home page',
                              },
                              {
                                key: 'aboutHeroImageUrl' as const,
                                title: 'About Us Page Showroom Photo',
                                hint: 'Top right showcase image on the About Us page',
                              },
                              {
                                key: 'shopBannerImageUrl' as const,
                                title: 'Category Page Default Banner',
                                hint: 'Banner shown for All Categories & New Arrivals',
                              },
                              {
                                key: 'contactHeroImageUrl' as const,
                                title: 'Contact Us Page Showroom Photo',
                                hint: 'Showroom hero photo on the Contact Us page',
                              },
                              {
                                key: 'footerPromoImageUrl' as const,
                                title: 'Footer Featured Card Photo',
                                hint: 'Featured collection thumbnail in the Footer',
                              },
                            ] as Array<{
                              key:
                                | 'logoUrl'
                                | 'heroImageUrl'
                                | 'saleImageUrl'
                                | 'aboutHeroImageUrl'
                                | 'shopBannerImageUrl'
                                | 'contactHeroImageUrl'
                                | 'footerPromoImageUrl';
                              title: string;
                              hint: string;
                              contain?: boolean;
                            }>
                          ).map((slot) => {
                            const currentVal = settingsForm[slot.key] || '';
                            const draftKey = `setting-${slot.key}`;
                            const inputVal =
                              draftUrls[draftKey] !== undefined ? draftUrls[draftKey] : currentVal;

                            return (
                              <div
                                key={slot.key}
                                className="border border-neutral-200 bg-[#F8F9FA] p-3.5 flex flex-col justify-between gap-3"
                              >
                                <div className="space-y-2">
                                  <div>
                                    <p className="text-xs font-bold text-[#1E1E24]">{slot.title}</p>
                                    <p className="text-[11px] text-[#6C757D]">{slot.hint}</p>
                                  </div>
                                  <div className="aspect-[16/9] bg-white border border-neutral-200 overflow-hidden flex items-center justify-center">
                                    {currentVal ? (
                                      <img
                                        src={currentVal}
                                        alt={slot.title}
                                        className={`w-full h-full ${
                                          slot.contain
                                            ? 'object-contain p-3'
                                            : 'object-cover object-center'
                                        }`}
                                      />
                                    ) : (
                                      <span className="text-[11px] text-[#6C757D]">
                                        No Photo Set
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <div className="flex gap-1.5">
                                    <label className="flex-1 py-1.5 px-2.5 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-[11px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors">
                                      <Upload className="w-3 h-3" />
                                      <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) =>
                                          handleImageFileUpload(
                                            e,
                                            async (url) => {
                                              setDraftUrls((prev) => {
                                                const next = { ...prev };
                                                delete next[draftKey];
                                                return next;
                                              });
                                              await persistSettingsUpdate(
                                                (cur) => ({ ...cur, [slot.key]: url }),
                                                `${slot.title} updated live.`
                                              );
                                            }
                                          )
                                        }
                                      />
                                    </label>
                                    {currentVal && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setDraftUrls((prev) => {
                                            const next = { ...prev };
                                            delete next[draftKey];
                                            return next;
                                          });
                                          void persistSettingsUpdate(
                                            (cur) => ({ ...cur, [slot.key]: '' }),
                                            `${slot.title} cleared.`
                                          );
                                        }}
                                        className="px-2.5 py-1.5 bg-white border border-neutral-300 text-[11px] text-[#6C757D] hover:text-[#8B1E24]"
                                      >
                                        Clear
                                      </button>
                                    )}
                                  </div>

                                  <div className="flex gap-1.5">
                                    <input
                                      type="text"
                                      value={inputVal}
                                      onChange={(e) =>
                                        setDraftUrls((prev) => ({
                                          ...prev,
                                          [draftKey]: e.target.value,
                                        }))
                                      }
                                      placeholder="/uploads/... or https://..."
                                      className="flex-1 min-w-0 px-2 py-1.5 bg-white border border-neutral-300 text-[11px] font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void persistSettingsUpdate(
                                          (cur) => ({ ...cur, [slot.key]: inputVal.trim() }),
                                          `${slot.title} saved live.`
                                        )
                                      }
                                      className="px-2.5 py-1.5 bg-white border border-[#1E1E24] text-[11px] font-semibold text-[#1E1E24] hover:bg-[#1E1E24] hover:text-white"
                                    >
                                      Apply
                                    </button>
                                  </div>

                                  {!slot.contain && (
                                    <div className="flex flex-wrap gap-1">
                                      {STUDIO_PRESET_IMAGES.slice(0, 3).map((preset) => (
                                        <button
                                          key={preset.url}
                                          type="button"
                                          onClick={() =>
                                            void persistSettingsUpdate(
                                              (cur) => ({ ...cur, [slot.key]: preset.url }),
                                              `${slot.title} updated live.`
                                            )
                                          }
                                          className="px-1.5 py-0.5 bg-white border border-neutral-300 text-[10px] text-[#6C757D] hover:border-[#8B1E24] hover:text-[#1E1E24]"
                                        >
                                          {preset.label.split(' ')[0]}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 2. FACE PHOTOS (ABOUT US LEADERSHIP & TEAM) */}
                    {(photoStudioSection === 'all' || photoStudioSection === 'faces') && (
                      <div className="space-y-3 pt-4 border-t border-neutral-200">
                        <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
                          Face Photos — Chairman, Director &amp; Team (About Us Page)
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          {(settingsForm.leadershipTeam || []).map((member, idx) => {
                            const draftKey = `face-${member.id}`;
                            const inputVal =
                              draftUrls[draftKey] !== undefined
                                ? draftUrls[draftKey]
                                : member.photoUrl || '';

                            return (
                              <div
                                key={member.id}
                                className="border border-neutral-200 bg-[#F8F9FA] p-3.5 flex flex-col justify-between gap-3"
                              >
                                <div className="space-y-2">
                                  <div className="aspect-square bg-white border border-neutral-200 overflow-hidden flex items-center justify-center">
                                    {member.photoUrl ? (
                                      <img
                                        src={member.photoUrl}
                                        alt={member.name}
                                        className="w-full h-full object-cover object-top"
                                      />
                                    ) : (
                                      <span className="text-[11px] text-[#6C757D] text-center px-2">
                                        Monogram Fallback ({member.name.slice(0, 2)})
                                      </span>
                                    )}
                                  </div>
                                  <div>
                                    <p className="text-xs font-bold text-[#1E1E24] truncate">
                                      {member.name}
                                    </p>
                                    <p className="text-[11px] text-[#8B1E24] truncate">
                                      {member.role}
                                    </p>
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <div className="flex gap-1.5">
                                    <label className="flex-1 py-1.5 px-2 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-[11px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors">
                                      <Upload className="w-3 h-3" />
                                      <span>
                                        {uploadingImage ? 'Uploading...' : 'Upload Face Photo'}
                                      </span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) =>
                                          handleImageFileUpload(e, async (url) => {
                                            setDraftUrls((prev) => {
                                              const next = { ...prev };
                                              delete next[draftKey];
                                              return next;
                                            });
                                            await persistSettingsUpdate((cur) => {
                                              const nextTeam = [...(cur.leadershipTeam || [])];
                                              nextTeam[idx] = { ...nextTeam[idx], photoUrl: url };
                                              return { ...cur, leadershipTeam: nextTeam };
                                            }, `${member.name}'s face photo updated live.`);
                                          })
                                        }
                                      />
                                    </label>
                                    {member.photoUrl && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void persistSettingsUpdate((cur) => {
                                            const nextTeam = [...(cur.leadershipTeam || [])];
                                            nextTeam[idx] = { ...nextTeam[idx], photoUrl: '' };
                                            return { ...cur, leadershipTeam: nextTeam };
                                          }, `${member.name}'s photo removed.`)
                                        }
                                        className="px-2 py-1.5 bg-white border border-neutral-300 text-[11px] text-[#6C757D] hover:text-[#8B1E24]"
                                      >
                                        Clear
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex gap-1.5">
                                    <input
                                      type="text"
                                      value={inputVal}
                                      onChange={(e) =>
                                        setDraftUrls((prev) => ({
                                          ...prev,
                                          [draftKey]: e.target.value,
                                        }))
                                      }
                                      placeholder="Face photo URL..."
                                      className="flex-1 min-w-0 px-2 py-1.5 bg-white border border-neutral-300 text-[11px] font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void persistSettingsUpdate((cur) => {
                                          const nextTeam = [...(cur.leadershipTeam || [])];
                                          nextTeam[idx] = {
                                            ...nextTeam[idx],
                                            photoUrl: inputVal.trim(),
                                          };
                                          return { ...cur, leadershipTeam: nextTeam };
                                        }, `${member.name}'s face photo saved live.`)
                                      }
                                      className="px-2 py-1.5 bg-white border border-[#1E1E24] text-[11px] font-semibold text-[#1E1E24] hover:bg-[#1E1E24] hover:text-white"
                                    >
                                      Apply
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 3. CATEGORY & CATEGORY PAGE PHOTOS */}
                    {(photoStudioSection === 'all' || photoStudioSection === 'categories') && (
                      <div className="space-y-3 pt-4 border-t border-neutral-200">
                        <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
                          Category Photos (Homepage Grid &amp; Category Page Header)
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          {categories.map((cat) => {
                            const draftKey = `cat-${cat.id}`;
                            const inputVal =
                              draftUrls[draftKey] !== undefined
                                ? draftUrls[draftKey]
                                : cat.imageUrl || '';

                            return (
                              <div
                                key={cat.id}
                                className="border border-neutral-200 bg-[#F8F9FA] p-3.5 flex flex-col justify-between gap-3"
                              >
                                <div className="space-y-2">
                                  <div className="aspect-[4/3] bg-white border border-neutral-200 overflow-hidden flex items-center justify-center">
                                    {cat.imageUrl ? (
                                      <img
                                        src={cat.imageUrl}
                                        alt={cat.name}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span className="text-[11px] text-[#6C757D]">
                                        No Category Photo
                                      </span>
                                    )}
                                  </div>
                                  <div>
                                    <p className="text-xs font-bold text-[#1E1E24] truncate">
                                      {cat.name}
                                    </p>
                                    <p className="text-[11px] font-mono text-[#6C757D]">
                                      /{cat.slug}
                                    </p>
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <div className="flex gap-1.5">
                                    <label className="flex-1 py-1.5 px-2 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-[11px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors">
                                      <Upload className="w-3 h-3" />
                                      <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) =>
                                          handleImageFileUpload(e, async (url) => {
                                            setDraftUrls((prev) => {
                                              const next = { ...prev };
                                              delete next[draftKey];
                                              return next;
                                            });
                                            await quickSaveCategoryPhoto(cat, url);
                                          })
                                        }
                                      />
                                    </label>
                                    {cat.imageUrl && (
                                      <button
                                        type="button"
                                        onClick={() => void quickSaveCategoryPhoto(cat, '')}
                                        className="px-2 py-1.5 bg-white border border-neutral-300 text-[11px] text-[#6C757D] hover:text-[#8B1E24]"
                                      >
                                        Clear
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex gap-1.5">
                                    <input
                                      type="text"
                                      value={inputVal}
                                      onChange={(e) =>
                                        setDraftUrls((prev) => ({
                                          ...prev,
                                          [draftKey]: e.target.value,
                                        }))
                                      }
                                      placeholder="/uploads/... or URL"
                                      className="flex-1 min-w-0 px-2 py-1.5 bg-white border border-neutral-300 text-[11px] font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void quickSaveCategoryPhoto(cat, inputVal.trim())
                                      }
                                      className="px-2 py-1.5 bg-white border border-[#1E1E24] text-[11px] font-semibold text-[#1E1E24] hover:bg-[#1E1E24] hover:text-white"
                                    >
                                      Apply
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 4. PRODUCT & LOOKBOOK PHOTOS */}
                    {(photoStudioSection === 'all' || photoStudioSection === 'catalog') && (
                      <div className="space-y-4 pt-4 border-t border-neutral-200">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
                            Product Photos ({products.length}) &amp; Digital Lookbook Swatches (
                            {catalogue.length})
                          </h4>
                          <p className="text-[11px] text-[#6C757D] mt-0.5">
                            Instantly replace any product card photo or fabric lookbook photo.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                          {products.map((p) => {
                            const draftKey = `prod-${p.id}`;
                            const inputVal =
                              draftUrls[draftKey] !== undefined
                                ? draftUrls[draftKey]
                                : p.imageUrl || '';

                            return (
                              <div
                                key={p.id}
                                className="border border-neutral-200 bg-[#F8F9FA] p-3 flex flex-col justify-between gap-2.5"
                              >
                                <div className="space-y-2">
                                  <div className="aspect-[4/3] bg-white border border-neutral-200 overflow-hidden">
                                    <ProductVisual
                                      imageUrl={p.imageUrl}
                                      artworkKey={p.artworkKey}
                                      name={p.name}
                                    />
                                  </div>
                                  <div>
                                    <p className="text-xs font-bold text-[#1E1E24] truncate">
                                      {p.name}
                                    </p>
                                    <p className="text-[10px] font-mono text-[#6C757D]">
                                      {p.sku} · {formatCategoryLabel(p.category, categories)}
                                    </p>
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  <label className="w-full py-1.5 px-2 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-[11px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors">
                                    <Upload className="w-3 h-3" />
                                    <span>
                                      {uploadingImage ? 'Uploading...' : 'Change Product Photo'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) =>
                                        handleImageFileUpload(e, async (url) => {
                                          setDraftUrls((prev) => {
                                            const next = { ...prev };
                                            delete next[draftKey];
                                            return next;
                                          });
                                          await quickSaveProductPhoto(p, url);
                                        })
                                      }
                                    />
                                  </label>
                                  <div className="flex gap-1">
                                    <input
                                      type="text"
                                      value={inputVal}
                                      onChange={(e) =>
                                        setDraftUrls((prev) => ({
                                          ...prev,
                                          [draftKey]: e.target.value,
                                        }))
                                      }
                                      placeholder="Photo URL..."
                                      className="flex-1 min-w-0 px-2 py-1 bg-white border border-neutral-300 text-[10px] font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void quickSaveProductPhoto(p, inputVal.trim())
                                      }
                                      className="px-2 py-1 bg-white border border-[#1E1E24] text-[10px] font-semibold hover:bg-[#1E1E24] hover:text-white"
                                    >
                                      Apply
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {catalogue.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2">
                            {catalogue.map((item) => {
                              const draftKey = `catlog-${item.id}`;
                              const inputVal =
                                draftUrls[draftKey] !== undefined
                                  ? draftUrls[draftKey]
                                  : item.imageUrl || '';

                              return (
                                <div
                                  key={item.id}
                                  className="border border-neutral-200 bg-white p-3 flex flex-col justify-between gap-2.5"
                                >
                                  <div className="space-y-2">
                                    <div className="aspect-[16/10] border border-neutral-200 overflow-hidden bg-[#F8F9FA]">
                                      {item.imageUrl ? (
                                        <img
                                          src={item.imageUrl}
                                          alt={item.title}
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <div
                                          className="w-full h-full flex items-center justify-center text-[10px] font-mono text-white/80"
                                          style={{ backgroundColor: item.colorHex || '#243142' }}
                                        >
                                          Woven Swatch ({item.code})
                                        </div>
                                      )}
                                    </div>
                                    <div>
                                      <p className="text-xs font-bold text-[#1E1E24] truncate">
                                        {item.title}
                                      </p>
                                      <p className="text-[10px] font-mono text-[#6C757D]">
                                        Lookbook · {item.code}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="space-y-1.5">
                                    <div className="flex gap-1">
                                      <label className="flex-1 py-1.5 px-2 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-[11px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors">
                                        <Upload className="w-3 h-3" />
                                        <span>Upload Swatch Photo</span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          onChange={(e) =>
                                            handleImageFileUpload(e, async (url) => {
                                              setDraftUrls((prev) => {
                                                const next = { ...prev };
                                                delete next[draftKey];
                                                return next;
                                              });
                                              await quickSaveCataloguePhoto(item, url);
                                            })
                                          }
                                        />
                                      </label>
                                      {item.imageUrl && (
                                        <button
                                          type="button"
                                          onClick={() => void quickSaveCataloguePhoto(item, '')}
                                          className="px-2 py-1 bg-white border border-neutral-300 text-[10px] text-[#6C757D] hover:text-[#8B1E24]"
                                        >
                                          Clear
                                        </button>
                                      )}
                                    </div>
                                    <div className="flex gap-1">
                                      <input
                                        type="text"
                                        value={inputVal}
                                        onChange={(e) =>
                                          setDraftUrls((prev) => ({
                                            ...prev,
                                            [draftKey]: e.target.value,
                                          }))
                                        }
                                        placeholder="Photo URL..."
                                        className="flex-1 min-w-0 px-2 py-1 bg-white border border-neutral-300 text-[10px] font-mono"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void quickSaveCataloguePhoto(item, inputVal.trim())
                                        }
                                        className="px-2 py-1 bg-white border border-[#1E1E24] text-[10px] font-semibold hover:bg-[#1E1E24] hover:text-white"
                                      >
                                        Apply
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {renderCategoryManager()}

                  <form onSubmit={handleSaveSettings} className="space-y-6">
                  {/* Website Logo & Storefront Mode */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-5">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24] border-b border-neutral-200 pb-3">
                      Website Logo (Auto-Adjusting Any Size) &amp; Store Mode
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                      <div className="md:col-span-5 bg-[#F8F9FA] border border-neutral-200 p-6 flex flex-col items-center justify-center min-h-[120px]">
                        <span className="text-[10px] font-semibold uppercase tracking-widest text-[#6C757D] mb-3">
                          Live Header Logo Preview
                        </span>
                        {settingsForm.logoUrl ? (
                          <img
                            src={settingsForm.logoUrl}
                            alt="Website Logo Preview"
                            style={{ maxHeight: `${settingsForm.logoHeightPx || 48}px` }}
                            className="w-auto max-w-[220px] object-contain"
                          />
                        ) : (
                          <div className="border-2 border-[#1E1E24] px-4 py-1.5 bg-white">
                            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#1E1E24]">
                              {settingsForm.brandName.toUpperCase()}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-7 space-y-4">
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Upload Any Logo Image (PNG, JPG, WebP, SVG)
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={settingsForm.logoUrl}
                              onChange={(e) =>
                                setSettingsForm({ ...settingsForm, logoUrl: e.target.value })
                              }
                              placeholder="Leave empty for boxed wordmark"
                              className="flex-1 min-w-[180px] px-3 py-2 border border-neutral-300 text-xs font-mono"
                            />
                            <label className="px-4 py-2 bg-[#1E1E24] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingImage ? 'Uploading...' : 'Upload Logo'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageFileUpload(e, (url) =>
                                    setSettingsForm((s) => (s ? { ...s, logoUrl: url } : s))
                                  )
                                }
                              />
                            </label>
                            {settingsForm.logoUrl && (
                              <button
                                type="button"
                                onClick={() => setSettingsForm({ ...settingsForm, logoUrl: '' })}
                                className="px-3 py-2 border border-neutral-300 text-xs font-semibold text-[#6C757D] hover:text-[#8B1E24]"
                              >
                                Reset to Wordmark
                              </button>
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <label className="font-semibold">
                              Auto-Fit Max Logo Height ({settingsForm.logoHeightPx || 48}px)
                            </label>
                            <span className="text-[#6C757D]">
                              Width scales proportionally for any aspect ratio
                            </span>
                          </div>
                          <input
                            type="range"
                            min={30}
                            max={80}
                            value={settingsForm.logoHeightPx || 48}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                logoHeightPx: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[#8B1E24]"
                          />
                        </div>

                        <label className="flex items-start gap-2.5 p-3 bg-[#F8F9FA] border border-neutral-200 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settingsForm.showcaseOnlyMode}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                showcaseOnlyMode: e.target.checked,
                              })
                            }
                            className="mt-0.5 accent-[#8B1E24]"
                          />
                          <span>
                            <strong className="text-[#1E1E24] block">
                              Showcase &amp; History Mode (Disable Online Selling)
                            </strong>
                            <span className="text-[#6C757D]">
                              Share product details, categories, shop history, and customer inquiries
                              without online cart checkout. Uncheck anytime to enable online orders.
                            </span>
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Hero Banner Settings */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24] border-b border-neutral-200 pb-3">
                      Hero Banner Settings
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Hero Headline</label>
                        <input
                          type="text"
                          value={settingsForm.heroHeadline}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, heroHeadline: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Hero CTA Button</label>
                        <input
                          type="text"
                          value={settingsForm.heroCtaText}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, heroCtaText: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Hero Subtitle</label>
                      <textarea
                        rows={2}
                        value={settingsForm.heroSubtitle}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-neutral-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Hero Banner Image URL or Upload
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={settingsForm.heroImageUrl}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, heroImageUrl: e.target.value })
                          }
                          className="flex-1 px-3 py-2 border border-neutral-300 text-xs font-mono"
                        />
                        <label className="px-4 py-2 bg-[#1E1E24] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleImageFileUpload(e, (url) =>
                                setSettingsForm((s) => (s ? { ...s, heroImageUrl: url } : s))
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* About Page, Story & Shop History Editor */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24]">
                        About Page, Heritage Story &amp; Milestones
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsForm({
                            ...settingsForm,
                            milestones: [
                              ...settingsForm.milestones,
                              { year: '2026', title: 'New Milestone', description: '' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E24]"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Milestone
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          About Hero Headline
                        </label>
                        <input
                          type="text"
                          value={settingsForm.aboutHeroHeadline || ''}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              aboutHeroHeadline: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Our Story Title
                        </label>
                        <input
                          type="text"
                          value={settingsForm.aboutStoryTitle || ''}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              aboutStoryTitle: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        About Hero Subheadline
                      </label>
                      <textarea
                        rows={2}
                        value={settingsForm.aboutHeroSubheadline || ''}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            aboutHeroSubheadline: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-neutral-300 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Our Story Paragraphs (separate paragraphs with an empty line)
                      </label>
                      <textarea
                        rows={6}
                        value={(settingsForm.aboutStoryParagraphs || []).join('\n\n')}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            aboutStoryParagraphs: e.target.value
                              .split(/\n\s*\n/)
                              .map((p) => p.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full px-3 py-2 border border-neutral-300 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Journey Section Headline
                        </label>
                        <input
                          type="text"
                          value={settingsForm.historyHeadline}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, historyHeadline: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Journey Intro</label>
                        <input
                          type="text"
                          value={settingsForm.historyIntro}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, historyIntro: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      {settingsForm.milestones.map((m, idx) => (
                        <div
                          key={idx}
                          className="bg-[#F8F9FA] border border-neutral-200 p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
                        >
                          <input
                            type="text"
                            value={m.year}
                            onChange={(e) => {
                              const next = [...settingsForm.milestones];
                              next[idx] = { ...next[idx], year: e.target.value };
                              setSettingsForm({ ...settingsForm, milestones: next });
                            }}
                            placeholder="Year"
                            className="md:col-span-2 px-2.5 py-2 bg-white border border-neutral-300 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={m.title}
                            onChange={(e) => {
                              const next = [...settingsForm.milestones];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setSettingsForm({ ...settingsForm, milestones: next });
                            }}
                            placeholder="Milestone Title"
                            className="md:col-span-4 px-2.5 py-2 bg-white border border-neutral-300 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={m.description}
                            onChange={(e) => {
                              const next = [...settingsForm.milestones];
                              next[idx] = { ...next[idx], description: e.target.value };
                              setSettingsForm({ ...settingsForm, milestones: next });
                            }}
                            placeholder="Milestone story..."
                            className="md:col-span-5 px-2.5 py-2 bg-white border border-neutral-300 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSettingsForm({
                                ...settingsForm,
                                milestones: settingsForm.milestones.filter((_, i) => i !== idx),
                              })
                            }
                            className="md:col-span-1 p-2 text-[#6C757D] hover:text-[#8B1E24]"
                            aria-label="Remove milestone"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Leadership & Team Member Photos & Details */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24]">
                          Chairman, Director &amp; Team Members (Photos &amp; Details)
                        </h3>
                        <p className="text-xs text-[#6C757D] mt-0.5">
                          Upload portraits and manage profiles displayed on the About Us page.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsForm({
                            ...settingsForm,
                            leadershipTeam: [
                              ...(settingsForm.leadershipTeam || []),
                              {
                                id: `member-${Date.now()}`,
                                name: 'New Team Member',
                                role: 'Showroom Specialist',
                                tier: 'team',
                                sinceYear: 'Jashore Team',
                                photoUrl: '',
                                bio: '',
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E24]"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Member
                      </button>
                    </div>

                    <div className="space-y-4">
                      {(settingsForm.leadershipTeam || []).map((member, idx) => (
                        <div
                          key={member.id}
                          className="bg-[#F8F9FA] border border-neutral-200 p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
                        >
                          <div className="md:col-span-3 space-y-2">
                            <div className="aspect-square bg-white border border-neutral-200 overflow-hidden flex items-center justify-center">
                              {member.photoUrl ? (
                                <img
                                  src={member.photoUrl}
                                  alt={member.name}
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <span className="text-xs text-[#6C757D] text-center px-2">
                                  No Photo Uploaded
                                </span>
                              )}
                            </div>
                            <label className="w-full py-1.5 px-2 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-[11px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
                              <Upload className="w-3 h-3" />
                              <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageFileUpload(e, (url) =>
                                    setSettingsForm((s) => {
                                      if (!s) return s;
                                      const next = [...(s.leadershipTeam || [])];
                                      next[idx] = { ...next[idx], photoUrl: url };
                                      return { ...s, leadershipTeam: next };
                                    })
                                  )
                                }
                              />
                            </label>
                          </div>

                          <div className="md:col-span-9 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <input
                                type="text"
                                value={member.name}
                                onChange={(e) => {
                                  const next = [...(settingsForm.leadershipTeam || [])];
                                  next[idx] = { ...next[idx], name: e.target.value };
                                  setSettingsForm({ ...settingsForm, leadershipTeam: next });
                                }}
                                placeholder="Full Name"
                                className="px-2.5 py-2 bg-white border border-neutral-300 text-xs font-semibold"
                              />
                              <input
                                type="text"
                                value={member.role}
                                onChange={(e) => {
                                  const next = [...(settingsForm.leadershipTeam || [])];
                                  next[idx] = { ...next[idx], role: e.target.value };
                                  setSettingsForm({ ...settingsForm, leadershipTeam: next });
                                }}
                                placeholder="Role / Title"
                                className="px-2.5 py-2 bg-white border border-neutral-300 text-xs"
                              />
                              <div className="flex gap-2">
                                <select
                                  value={member.tier}
                                  onChange={(e) => {
                                    const next = [...(settingsForm.leadershipTeam || [])];
                                    next[idx] = {
                                      ...next[idx],
                                      tier: e.target.value as LeadershipMember['tier'],
                                    };
                                    setSettingsForm({ ...settingsForm, leadershipTeam: next });
                                  }}
                                  className="flex-1 px-2 py-2 bg-white border border-neutral-300 text-xs"
                                >
                                  <option value="chairman">Chairman</option>
                                  <option value="director">Director / GM</option>
                                  <option value="team">Team Member</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSettingsForm({
                                      ...settingsForm,
                                      leadershipTeam: (settingsForm.leadershipTeam || []).filter(
                                        (_, i) => i !== idx
                                      ),
                                    })
                                  }
                                  className="p-2 text-[#6C757D] hover:text-[#8B1E24] bg-white border border-neutral-300"
                                  aria-label="Remove member"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                value={member.sinceYear}
                                onChange={(e) => {
                                  const next = [...(settingsForm.leadershipTeam || [])];
                                  next[idx] = { ...next[idx], sinceYear: e.target.value };
                                  setSettingsForm({ ...settingsForm, leadershipTeam: next });
                                }}
                                placeholder="Tenure badge (e.g. Since 1983)"
                                className="px-2.5 py-2 bg-white border border-neutral-300 text-xs"
                              />
                              <input
                                type="text"
                                value={member.photoUrl}
                                onChange={(e) => {
                                  const next = [...(settingsForm.leadershipTeam || [])];
                                  next[idx] = { ...next[idx], photoUrl: e.target.value };
                                  setSettingsForm({ ...settingsForm, leadershipTeam: next });
                                }}
                                placeholder="Photo URL (/uploads/...)"
                                className="px-2.5 py-2 bg-white border border-neutral-300 text-xs font-mono"
                              />
                            </div>

                            <textarea
                              rows={2}
                              value={member.bio}
                              onChange={(e) => {
                                const next = [...(settingsForm.leadershipTeam || [])];
                                next[idx] = { ...next[idx], bio: e.target.value };
                                setSettingsForm({ ...settingsForm, leadershipTeam: next });
                              }}
                              placeholder="Member biography & responsibilities..."
                              className="w-full px-2.5 py-2 bg-white border border-neutral-300 text-xs"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Showroom Showcase & Contact Details */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24] border-b border-neutral-200 pb-3">
                      Showroom Showcase, Brand Identity &amp; Contact Details
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Brand Name</label>
                        <input
                          type="text"
                          value={settingsForm.brandName}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, brandName: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Tagline</label>
                        <input
                          type="text"
                          value={settingsForm.tagline}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, tagline: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Showcase Section Title
                        </label>
                        <input
                          type="text"
                          value={settingsForm.saleSectionTitle}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, saleSectionTitle: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Showcase Headline
                        </label>
                        <input
                          type="text"
                          value={settingsForm.saleHeadline}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, saleHeadline: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">HQ Address</label>
                        <input
                          type="text"
                          value={settingsForm.hqAddress}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, hqAddress: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Customer Care Phone
                        </label>
                        <input
                          type="text"
                          value={settingsForm.supportPhone}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, supportPhone: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          WhatsApp Inquiries Phone
                        </label>
                        <input
                          type="text"
                          value={settingsForm.whatsappPhone || ''}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, whatsappPhone: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Showroom Opening Hours
                        </label>
                        <input
                          type="text"
                          value={settingsForm.showroomHours || ''}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, showroomHours: e.target.value })
                          }
                          placeholder="Saturday – Thursday: 10:00 AM – 10:00 PM"
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Contact Email</label>
                        <input
                          type="email"
                          value={settingsForm.contactEmail}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, contactEmail: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Footer Copyright</label>
                        <input
                          type="text"
                          value={settingsForm.copyrightText}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, copyrightText: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-neutral-300 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Showcase Description
                      </label>
                      <textarea
                        rows={2}
                        value={settingsForm.saleDescription}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, saleDescription: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-neutral-300 text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-8 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em]"
                  >
                    Save &amp; Publish All Storefront Changes
                  </button>
                  </form>
                </div>
              )}

              {/* TAB 4: REVIEWS, PROMOS & INBOX */}
              {activeTab === 'promos-inbox' && (
                <div className="space-y-8">
                  {/* Customer Reviews Moderation */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24] flex items-center gap-2">
                      <Star className="w-4 h-4 text-[#8B1E24]" />
                      Customer Reviews ({reviews.length})
                    </h3>
                    {reviews.length === 0 ? (
                      <p className="text-xs text-[#6C757D]">No customer reviews submitted yet.</p>
                    ) : (
                      <div className="divide-y divide-neutral-200">
                        {reviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="py-4 flex flex-col sm:flex-row justify-between gap-4 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-[#1E1E24]">
                                  {rev.title}
                                </span>
                                <span className="font-mono font-bold text-[#8B1E24]">
                                  {rev.rating}/5 ★
                                </span>
                                <span className="text-[#6C757D]">
                                  · {formatShortDate(rev.createdAt)}
                                </span>
                              </div>
                              <p className="text-[#6C757D]">
                                {rev.customerName} ({rev.customerCity})
                                {rev.productName ? ` · ${rev.productName}` : ''}
                              </p>
                              <p className="text-[#1E1E24] pt-1">{rev.comment}</p>
                            </div>
                            <div className="flex items-start gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleReview(rev, !rev.isPublished)}
                                className={`px-3 py-1.5 font-semibold border ${
                                  rev.isPublished
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-neutral-100 border-neutral-300 text-[#6C757D]'
                                }`}
                              >
                                {rev.isPublished ? 'Published' : 'Hidden'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteReview(rev)}
                                className="p-1.5 text-[#6C757D] hover:text-[#8B1E24]"
                                aria-label="Delete review"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Inquiries */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24]">
                      Customer Inquiries ({inquiries.length})
                    </h3>
                    {inquiries.length === 0 ? (
                      <p className="text-xs text-[#6C757D]">No customer inquiries yet.</p>
                    ) : (
                      <div className="divide-y divide-neutral-200">
                        {inquiries.map((iq) => (
                          <div
                            key={iq.id}
                            className="py-4 flex flex-col sm:flex-row justify-between gap-4"
                          >
                            <div className="space-y-1 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-[#1E1E24]">
                                  {iq.subject}
                                </span>
                                <span className="text-[#6C757D]">
                                  · {formatShortDate(iq.createdAt)}
                                </span>
                              </div>
                              <p className="text-[#6C757D]">
                                {iq.name} ({iq.email} {iq.phone ? `· ${iq.phone}` : ''})
                              </p>
                              <p className="text-[#1E1E24] pt-1">{iq.message}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleInquiryStatus(
                                  iq.id,
                                  iq.status === 'New' ? 'Resolved' : 'New'
                                )
                              }
                              className={`self-start px-3 py-1.5 text-xs font-semibold border shrink-0 ${
                                iq.status === 'Resolved'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-[#8B1E24] text-white border-[#8B1E24]'
                              }`}
                            >
                              {iq.status === 'Resolved' ? 'Resolved' : 'Mark Resolved'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Promo Codes */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24] flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#8B1E24]" />
                      Promo Codes
                    </h3>
                    <form onSubmit={handleCreatePromo} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="text"
                        required
                        value={newPromoCode}
                        onChange={(e) => setNewPromoCode(e.target.value)}
                        placeholder="CODE (e.g. EID20)"
                        className="px-3 py-2 border border-neutral-300 text-xs font-mono uppercase"
                      />
                      <input
                        type="number"
                        required
                        min={1}
                        max={80}
                        value={newPromoDiscount}
                        onChange={(e) => setNewPromoDiscount(e.target.value)}
                        placeholder="Discount %"
                        className="px-3 py-2 border border-neutral-300 text-xs"
                      />
                      <input
                        type="number"
                        required
                        min={0}
                        value={newPromoMin}
                        onChange={(e) => setNewPromoMin(e.target.value)}
                        placeholder="Min Order (BDT)"
                        className="px-3 py-2 border border-neutral-300 text-xs"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider"
                      >
                        Create Code
                      </button>
                    </form>

                    <div className="divide-y divide-neutral-200 border-t border-neutral-200 pt-2">
                      {promoCodes.map((pm) => (
                        <div
                          key={pm.id}
                          className="py-2.5 flex items-center justify-between text-xs gap-4"
                        >
                          <div>
                            <span className="font-mono font-bold text-[#1E1E24]">{pm.code}</span>
                            <span className="text-[#6C757D] ml-3 tabular-nums">
                              {pm.discountPercent}% Off · Min {formatBDT(pm.minOrderAmount)}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleTogglePromo(pm.id, !pm.active)}
                              className={`px-2.5 py-1 text-[11px] font-semibold border ${
                                pm.active
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-neutral-100 border-neutral-300 text-[#6C757D]'
                              }`}
                            >
                              {pm.active ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePromo(pm.id)}
                              className="text-[#6C757D] hover:text-[#8B1E24]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Newsletter Subscribers */}
                  <div className="bg-white border border-neutral-200 p-6 space-y-3">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24]">
                      Newsletter Subscribers ({subscribers.length})
                    </h3>
                    {subscribers.length === 0 ? (
                      <p className="text-xs text-[#6C757D]">No newsletter signups yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {subscribers.map((sub) => (
                          <span
                            key={sub.id}
                            className="text-xs font-mono bg-[#F8F9FA] border border-neutral-200 px-3 py-1.5"
                          >
                            {sub.email}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: BRANCHES & CATALOGUE */}
              {activeTab === 'branches-catalogue' && (
                <div className="space-y-8">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24]">
                        Store Branches ({branches.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBranch(null);
                          setBranchName('');
                          setBranchCity('');
                          setBranchAddress('');
                          setBranchPhone('+880 1700-000000');
                          setBranchHours('Daily: 10:30 AM – 9:30 PM');
                          setBranchMapsUrl('https://maps.google.com/?q=Bangladesh');
                          setBranchTailoring(true);
                          setBranchFlagship(false);
                          setBranchModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Branch
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {branches.map((b) => (
                        <div
                          key={b.id}
                          className="bg-white border border-neutral-200 p-4 flex items-start justify-between gap-4"
                        >
                          <div className="text-xs space-y-1">
                            <p className="font-bold text-sm text-[#1E1E24]">{b.name}</p>
                            <p className="text-[#6C757D]">{b.address}</p>
                            <p className="font-mono text-[#1E1E24]">{b.phone}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBranch(b);
                                setBranchName(b.name);
                                setBranchCity(b.city);
                                setBranchAddress(b.address);
                                setBranchPhone(b.phone);
                                setBranchHours(b.hours);
                                setBranchMapsUrl(b.mapsUrl);
                                setBranchTailoring(b.hasTailoring);
                                setBranchFlagship(b.isFlagship);
                                setBranchModalOpen(true);
                              }}
                              className="p-1.5 text-[#1E1E24] hover:text-[#8B1E24]"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBranch(b.id)}
                              className="p-1.5 text-[#6C757D] hover:text-[#8B1E24]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-neutral-200">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24] flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#8B1E24]" />
                        Digital Catalogue Fabrics ({catalogue.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(null);
                          setCatTitle('');
                          setCatCode(`CAT-${Math.floor(100 + Math.random() * 899)}`);
                          setCatCategory('suiting');
                          setCatSeason('Festive 2026');
                          setCatComposition('100% Super 120s Wool');
                          setCatWeight('260 GSM');
                          setCatColor('#1C2538');
                          setCatPattern('twill');
                          setCatRate('3600');
                          setCatDesc('');
                          setCatImageUrl('');
                          setCatModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E1E24] text-white text-xs font-bold uppercase tracking-wider"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Fabric Lookbook
                      </button>
                    </div>

                    <div className="bg-white border border-neutral-200 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8F9FA] text-[#6C757D] uppercase border-b border-neutral-200">
                          <tr>
                            <th className="px-4 py-3">Code</th>
                            <th className="px-4 py-3">Fabric Title</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Composition</th>
                            <th className="px-4 py-3 text-right">Rate/m</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200">
                          {catalogue.map((c) => (
                            <tr key={c.id} className="hover:bg-[#F8F9FA]">
                              <td className="px-4 py-3 font-mono">{c.code}</td>
                              <td className="px-4 py-3 font-semibold text-[#1E1E24]">{c.title}</td>
                              <td className="px-4 py-3 uppercase">{c.category}</td>
                              <td className="px-4 py-3 text-[#6C757D]">{c.composition}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">
                                {formatBDT(c.pricePerMeter)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCat(c);
                                    setCatTitle(c.title);
                                    setCatCode(c.code);
                                    setCatCategory(c.category);
                                    setCatSeason(c.season);
                                    setCatComposition(c.composition);
                                    setCatWeight(c.weightGsm);
                                    setCatColor(c.colorHex);
                                    setCatPattern(c.patternType);
                                    setCatRate(String(c.pricePerMeter));
                                    setCatDesc(c.description);
                                    setCatImageUrl(c.imageUrl);
                                    setCatModalOpen(true);
                                  }}
                                  className="p-1.5 text-[#1E1E24] hover:text-[#8B1E24]"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCatalogue(c.id)}
                                  className="p-1.5 text-[#6C757D] hover:text-[#8B1E24]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: ORDERS & TAILORING */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      ['All', 'Pending', 'Processing', 'Tailoring', 'Shipping', 'Delivered', 'Cancelled'] as const
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderStatusFilter(st)}
                        className={`px-3.5 py-2 text-xs font-semibold border transition-colors ${
                          orderStatusFilter === st
                            ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                            : 'bg-white text-[#6C757D] border-neutral-300 hover:text-[#1E1E24]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {filteredOrders.map((order) => (
                      <div
                        key={order.id}
                        className="bg-white border border-neutral-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <span className="font-mono font-bold text-sm text-[#1E1E24]">
                              {order.orderNumber}
                            </span>
                            <span className="text-[#6C757D]">
                              {formatShortDate(order.createdAt)}
                            </span>
                            <span className="text-[#6C757D]">·</span>
                            <span className="font-semibold text-[#1E1E24]">
                              {order.paymentMethod}
                              {order.paymentReference ? ` (${order.paymentReference})` : ''}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[#1E1E24]">
                            {order.customerName} ·{' '}
                            <span className="font-mono text-xs text-[#6C757D]">
                              {order.customerPhone}
                            </span>
                          </p>
                          <p className="text-xs text-[#6C757D]">
                            {order.shippingAddress}, {order.city}
                          </p>
                          <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#1E1E24]">
                            {order.items.map((it, idx) => (
                              <span key={idx}>
                                • {it.name} ({it.size}) × {it.quantity}
                                {it.tailoringNote ? ` [${it.tailoringNote}]` : ''}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right tabular-nums">
                            <span className="text-[11px] text-[#6C757D] block">Order Total</span>
                            <span className="text-base font-bold text-[#1E1E24]">
                              {formatBDT(order.totalAmount)}
                            </span>
                          </div>

                          <select
                            value={order.status}
                            onChange={(e) =>
                              handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                            }
                            aria-label={`Update status for ${order.orderNumber}`}
                            className="px-3 py-2 border border-neutral-300 bg-[#F8F9FA] text-xs font-bold text-[#1E1E24] focus:outline-none focus:border-[#8B1E24]"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Processing">Processing</option>
                            <option value="Tailoring">Tailoring</option>
                            <option value="Shipping">Shipping</option>
                            <option value="Delivered">Delivered</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Category Add/Edit Modal */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setCategoryModalOpen(false)} />
          <div className="relative z-10 bg-white border border-neutral-200 max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-neutral-200">
              <h3 className="font-serif text-xl font-semibold text-[#1E1E24]">
                {editingCategory ? 'Edit Category' : 'Add Product Category'}
              </h3>
              <button type="button" onClick={() => setCategoryModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category Name</label>
                  <input
                    type="text"
                    required
                    value={catItemName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCatItemName(val);
                      if (!editingCategory) {
                        setCatItemSlug(
                          val
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/(^-|-$)/g, '')
                        );
                      }
                    }}
                    placeholder="e.g. Sherwani & Ethnic"
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Slug</label>
                  <input
                    type="text"
                    value={catItemSlug}
                    onChange={(e) => setCatItemSlug(e.target.value)}
                    placeholder="e.g. sherwani"
                    className="w-full px-3 py-2 border border-neutral-300 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={catItemSubtitle}
                    onChange={(e) => setCatItemSubtitle(e.target.value)}
                    placeholder="Short category highlight"
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Display Order</label>
                  <input
                    type="number"
                    value={catItemOrder}
                    onChange={(e) => setCatItemOrder(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={catItemDesc}
                  onChange={(e) => setCatItemDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
              </div>
              <div className="bg-[#F8F9FA] border border-neutral-200 p-3 space-y-2">
                <label className="block font-semibold">Category Cover Image</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={catItemImage}
                    onChange={(e) => setCatItemImage(e.target.value)}
                    placeholder="/uploads/... or select preset below"
                    className="flex-1 px-2.5 py-2 bg-white border border-neutral-300 font-mono"
                  />
                  <label className="px-3 py-2 bg-[#1E1E24] text-white font-semibold cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFileUpload(e, (url) => setCatItemImage(url))}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {STUDIO_PRESET_IMAGES.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCatItemImage(preset.url)}
                      className="px-2 py-1 bg-white border border-neutral-300 text-[11px] hover:border-[#8B1E24]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="px-4 py-2 border border-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#8B1E24] text-white font-bold uppercase tracking-wider"
                >
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/55"
            onClick={() => setProductModalOpen(false)}
          />
          <div className="relative z-10 bg-white border border-neutral-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-5 border-b border-neutral-200">
              <h3 className="font-serif text-xl font-semibold text-[#1E1E24]">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button type="button" onClick={() => setProductModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Subtitle</label>
                  <input
                    type="text"
                    required
                    value={prodSubtitle}
                    onChange={(e) => setProdSubtitle(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Reference Price (BDT ৳)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Discount Price (BDT ৳, optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={prodDiscountPrice}
                    onChange={(e) => setProdDiscountPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Fabric Type</label>
                  <input
                    type="text"
                    required
                    value={prodFabric}
                    onChange={(e) => setProdFabric(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Sizes (comma separated, e.g. S, M, L, XL, Custom Tailoring)
                </label>
                <input
                  type="text"
                  value={prodSizes}
                  onChange={(e) => setProdSizes(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={3}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
              </div>

              <div className="bg-[#F8F9FA] border border-neutral-200 p-4 space-y-2.5">
                <label className="block font-semibold">Product Photo (Upload, URL, or Preset)</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={prodImageUrl}
                    onChange={(e) => setProdImageUrl(e.target.value)}
                    placeholder="/uploads/... or https://..."
                    className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-neutral-300 font-mono"
                  />
                  <label className="px-4 py-2 bg-[#1E1E24] text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFileUpload(e, (url) => setProdImageUrl(url))}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {STUDIO_PRESET_IMAGES.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setProdImageUrl(preset.url)}
                      className="px-2 py-1 bg-white border border-neutral-300 text-[11px] hover:border-[#8B1E24]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="accent-[#8B1E24]"
                  />
                  Featured on Homepage
                </label>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodNewArrival}
                    onChange={(e) => setProdNewArrival(e.target.checked)}
                    className="accent-[#8B1E24]"
                  />
                  New Arrival
                </label>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-5 py-2.5 border border-neutral-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#8B1E24] text-white font-bold uppercase tracking-wider"
                >
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Branch Add/Edit Modal */}
      {branchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setBranchModalOpen(false)} />
          <div className="relative z-10 bg-white border border-neutral-200 max-w-lg w-full p-6 shadow-2xl">
            <h3 className="font-serif text-xl font-semibold mb-4">
              {editingBranch ? 'Edit Branch' : 'Add Branch'}
            </h3>
            <form onSubmit={handleSaveBranch} className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Branch Name"
                className="w-full px-3 py-2 border border-neutral-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={branchCity}
                  onChange={(e) => setBranchCity(e.target.value)}
                  placeholder="City (e.g. Jashore)"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
                <input
                  type="text"
                  required
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  placeholder="Phone"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
              </div>
              <textarea
                rows={2}
                required
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                placeholder="Full Street Address"
                className="w-full px-3 py-2 border border-neutral-300 text-sm"
              />
              <input
                type="text"
                value={branchHours}
                onChange={(e) => setBranchHours(e.target.value)}
                placeholder="Opening Hours"
                className="w-full px-3 py-2 border border-neutral-300 text-sm"
              />
              <input
                type="url"
                value={branchMapsUrl}
                onChange={(e) => setBranchMapsUrl(e.target.value)}
                placeholder="Google Maps Link"
                className="w-full px-3 py-2 border border-neutral-300 text-sm"
              />
              <div className="flex gap-5 pt-1">
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={branchTailoring}
                    onChange={(e) => setBranchTailoring(e.target.checked)}
                    className="accent-[#8B1E24]"
                  />
                  In-House Tailoring
                </label>
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={branchFlagship}
                    onChange={(e) => setBranchFlagship(e.target.checked)}
                    className="accent-[#8B1E24]"
                  />
                  Flagship Showroom
                </label>
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBranchModalOpen(false)}
                  className="px-4 py-2 border border-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#8B1E24] text-white font-bold uppercase tracking-wider"
                >
                  Save Branch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Catalogue Add/Edit Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setCatModalOpen(false)} />
          <div className="relative z-10 bg-white border border-neutral-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <h3 className="font-serif text-xl font-semibold mb-4">
              {editingCat ? 'Edit Catalogue Fabric' : 'Add Catalogue Fabric'}
            </h3>
            <form onSubmit={handleSaveCatalogueItem} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={catTitle}
                  onChange={(e) => setCatTitle(e.target.value)}
                  placeholder="Fabric Title"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
                <input
                  type="text"
                  required
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value)}
                  placeholder="Code (e.g. CAT-SU-07)"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm font-mono"
                />
                <select
                  value={catCategory}
                  onChange={(e) => setCatCategory(e.target.value as 'suiting' | 'shirting')}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white"
                >
                  <option value="suiting">Suiting</option>
                  <option value="shirting">Shirting</option>
                </select>
                <input
                  type="text"
                  value={catSeason}
                  onChange={(e) => setCatSeason(e.target.value)}
                  placeholder="Season"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
                <input
                  type="text"
                  value={catComposition}
                  onChange={(e) => setCatComposition(e.target.value)}
                  placeholder="Composition"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
                <input
                  type="text"
                  value={catWeight}
                  onChange={(e) => setCatWeight(e.target.value)}
                  placeholder="Weight (e.g. 260 GSM)"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value)}
                    className="w-10 h-9 border border-neutral-300"
                  />
                  <select
                    value={catPattern}
                    onChange={(e) =>
                      setCatPattern(e.target.value as CatalogueItem['patternType'])
                    }
                    className="flex-1 px-3 py-2 border border-neutral-300 text-sm bg-white"
                  >
                    <option value="twill">Twill</option>
                    <option value="pinstripe">Pinstripe</option>
                    <option value="herringbone">Herringbone</option>
                    <option value="check">Windowpane Check</option>
                    <option value="oxford">Oxford</option>
                    <option value="solid">Solid</option>
                  </select>
                </div>
                <input
                  type="number"
                  required
                  value={catRate}
                  onChange={(e) => setCatRate(e.target.value)}
                  placeholder="Rate per meter (BDT)"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
              </div>
              <textarea
                rows={2}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Fabric description"
                className="w-full px-3 py-2 border border-neutral-300 text-sm"
              />
              <div className="bg-[#F8F9FA] border border-neutral-200 p-3 space-y-2">
                <label className="block font-semibold">
                  Lookbook Fabric Photo (Upload, URL, or Leave Blank for Woven Swatch)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={catImageUrl}
                    onChange={(e) => setCatImageUrl(e.target.value)}
                    placeholder="Optional photo URL (leave blank for woven swatch)"
                    className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-neutral-300 font-mono"
                  />
                  <label className="px-3.5 py-2 bg-[#1E1E24] text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFileUpload(e, (url) => setCatImageUrl(url))}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {STUDIO_PRESET_IMAGES.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCatImageUrl(preset.url)}
                      className="px-2 py-1 bg-white border border-neutral-300 text-[11px] hover:border-[#8B1E24]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-4 py-2 border border-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#8B1E24] text-white font-bold uppercase tracking-wider"
                >
                  Save Fabric
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
