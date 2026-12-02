import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  Check,
  Edit3,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  Layers,
  Lock,
  LogOut,
  Package,
  Plus,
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
  type CloudCustomerReview,
  compressDataUrlForFirestore,
  deleteCloudBranch,
  deleteCloudCatalogueItem,
  deleteCloudCategory,
  deleteCloudProduct,
  deleteCloudReview,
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
    user: firebaseUser,
    isAdmin: isCloudAdmin,
    authReady,
    authError: cloudAuthError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();
  const [backendMode, setBackendMode] = useState<'detecting' | 'express' | 'cloud'>('detecting');
  const [token, setToken] = useState<string>('');
  const [authStatus, setAuthStatus] = useState<{
    loaded: boolean;
    configured: boolean;
    envOverride: boolean;
  }>({ loaded: false, configured: true, envOverride: false });

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');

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
  const [syncingCloud, setSyncingCloud] = useState(false);

  const notify = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(''), 3500);
  };

  useEffect(() => {
    fetch('/api/admin/auth-status', { cache: 'no-store' })
      .then(async (r) => {
        if (!isJsonResponse(r)) {
          setBackendMode('cloud');
          setAuthStatus({ loaded: true, configured: true, envOverride: false });
          return;
        }
        const data = await r.json();
        setBackendMode('express');
        setAuthStatus({
          loaded: true,
          configured: Boolean(data.configured),
          envOverride: Boolean(data.envOverride),
        });
      })
      .catch(() => {
        setBackendMode('cloud');
        setAuthStatus({ loaded: true, configured: true, envOverride: false });
      });
  }, []);

  const loadAdminOverview = useCallback(
    async (bearer: string) => {
      setLoadingData(true);
      try {
        let nextCategories: CategoryItem[] = [];
        let nextProducts: Product[] = [];
        let nextBranches: Branch[] = [];
        let nextCatalogue: CatalogueItem[] = [];
        let nextReviews: CloudCustomerReview[] = [];
        let nextSettings: SiteSettings | null = null;
        let nextOrders: Order[] = [];
        let nextPromos: PromoCode[] = [];
        let nextInquiries: Inquiry[] = [];
        let nextSubscribers: NewsletterSubscriber[] = [];
        let expressMetrics: DashboardMetrics | null = null;

        if (backendMode === 'express' && bearer && bearer !== 'cloud') {
          try {
            const res = await fetch('/api/admin/overview', {
              headers: { Authorization: `Bearer ${bearer}` },
            });
            if (res.status === 401) {
              setToken('');
            } else if (isJsonResponse(res)) {
              const data = await res.json();
              expressMetrics = data.metrics;
              nextCategories = data.categories || [];
              nextProducts = data.products || [];
              nextOrders = data.orders || [];
              nextBranches = data.branches || [];
              nextCatalogue = data.catalogue || [];
              nextPromos = data.promoCodes || [];
              nextInquiries = data.inquiries || [];
              nextReviews = data.reviews || [];
              nextSubscribers = data.subscribers || [];
              nextSettings = data.settings;
            }
          } catch {
            // Fall through cleanly to Cloud Firestore
          }
        }

        if (backendMode === 'cloud' || isCloudAdmin || !nextSettings) {
          const [cloudData, adminReviews] = await Promise.all([
            loadCloudStorefront(),
            loadAllCloudReviewsForAdmin(),
          ]);

          if (cloudData.hasCloudSettings || !nextSettings) {
            nextSettings = cloudData.settings;
          }
          if (cloudData.hasCloudCategories || nextCategories.length === 0) {
            nextCategories = cloudData.categories;
          }
          if (cloudData.hasCloudProducts || nextProducts.length === 0) {
            nextProducts = cloudData.products;
          }
          if (cloudData.hasCloudBranches || nextBranches.length === 0) {
            nextBranches = cloudData.branches;
          }
          if (cloudData.hasCloudCatalogue || nextCatalogue.length === 0) {
            nextCatalogue = cloudData.catalogue;
          }
          if (adminReviews.length > 0 && nextReviews.length === 0) {
            nextReviews = adminReviews;
          } else if (adminReviews.length > 0 && isCloudAdmin) {
            const seen = new Set<string>();
            const combined: CloudCustomerReview[] = [];
            for (const r of [...adminReviews, ...nextReviews]) {
              const key = `${r.customerName}::${r.title}::${r.comment}`;
              if (!seen.has(key)) {
                seen.add(key);
                combined.push(r);
              }
            }
            nextReviews = combined;
          }
        }

        const lowStock = nextProducts.filter((p) => p.stock <= 5);
        setMetrics(
          expressMetrics || {
            totalRevenue: 0,
            totalOrders: 0,
            pendingOrders: 0,
            tailoringOrders: 0,
            lowStockProducts: lowStock,
            recentOrders: [],
            totalProducts: nextProducts.length,
            totalSubscribers: nextSubscribers.length,
            unreadInquiries: nextInquiries.filter((i) => i.status === 'New').length,
            totalReviews: nextReviews.length,
          }
        );
        setCategories(nextCategories);
        setProducts(nextProducts);
        setOrders(nextOrders);
        setBranches(nextBranches);
        setCatalogue(nextCatalogue);
        setPromoCodes(nextPromos);
        setInquiries(nextInquiries);
        setReviews(nextReviews);
        setSubscribers(nextSubscribers);
        if (nextSettings) setSettingsForm(nextSettings);
      } finally {
        setLoadingData(false);
      }
    },
    [backendMode, isCloudAdmin]
  );

  const isAuthenticated =
    (backendMode === 'express' && Boolean(token)) ||
    (backendMode !== 'detecting' && Boolean(firebaseUser && isCloudAdmin));

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadAdminOverview(token || 'cloud');
  }, [isAuthenticated, token, loadAdminOverview]);

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passwordInput.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not set admin password.');
      } else {
        setToken(data.token);
        setAuthStatus((prev) => ({ ...prev, configured: true }));
        setPasswordInput('');
        setConfirmPasswordInput('');
      }
    } catch {
      setAuthError('Network error.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
      } else {
        setToken(data.token);
        setPasswordInput('');
      }
    } catch {
      setAuthError('Network error.');
    } finally {
      setAuthBusy(false);
    }
  };

  const readAndOptimizeImageDataUrl = async (file: File): Promise<string> => {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });

    const isRaster =
      file.type.startsWith('image/') &&
      file.type !== 'image/svg+xml' &&
      file.type !== 'image/gif';
    if (!isRaster) return rawDataUrl;

    // Resize or compress large raster uploads (e.g. phone portraits) so they upload reliably
    const needsCompress = file.size > 1.5 * 1024 * 1024;
    if (!needsCompress) return rawDataUrl;

    return await new Promise<string>((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 1800;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outputMime, 0.86));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });
  };

  const handleImageFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    onUploaded: (url: string) => void | Promise<void>,
    preserveTransparency = false
  ) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      if (isCloudAdmin || backendMode === 'cloud') {
        const compressedUrl = await compressDataUrlForFirestore(
          file,
          280000,
          preserveTransparency
        );
        await onUploaded(compressedUrl);
        notify('Photo compressed & published live to Cloud Database.');
        return;
      }

      if (token) {
        const dataUrl = await readAndOptimizeImageDataUrl(file);
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ dataUrl }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Image upload failed.');
        } else {
          await onUploaded(data.url);
          notify('Saved locally. Connect Google Admin for global Cloud sync.');
        }
        return;
      }

      notify('Connect Google Admin to upload and publish photos.');
    } catch {
      notify('Could not upload image.');
    } finally {
      inputEl.value = '';
      setUploadingImage(false);
    }
  };

  const handleSyncAllToCloud = async () => {
    if (!settingsForm || !isCloudAdmin) return;
    setSyncingCloud(true);
    try {
      await publishEntireStorefrontToCloud({
        settings: settingsForm,
        categories,
        products,
        branches,
        catalogue,
      });
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify('All logos, photos, categories & products synced to Cloud Database.');
    } catch {
      notify('Cloud sync failed. Check admin permissions and try again.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const persistSettingsUpdate = async (
    updater: (current: SiteSettings) => SiteSettings,
    successMessage = 'Website photo updated & published live.'
  ) => {
    if (!settingsForm) return;
    const nextSettings = updater(settingsForm);
    setSettingsForm(nextSettings);

    let savedCloud = false;
    let savedExpress = false;

    if (isCloudAdmin) {
      try {
        await saveCloudSettings(nextSettings);
        savedCloud = true;
      } catch {
        notify('Could not publish photo update to Cloud Firestore.');
        return;
      }
    }

    if (backendMode === 'express' && token) {
      try {
        const res = await fetch('/api/admin/settings', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(nextSettings),
        });
        savedExpress = res.ok;
      } catch {
        // Non-fatal if Cloud already succeeded
      }
    }

    if (savedCloud || savedExpress) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(successMessage);
    } else {
      notify('Could not publish photo update.');
    }
  };

  const quickSaveCategoryPhoto = async (cat: CategoryItem, imageUrl: string) => {
    let ok = false;
    if (isCloudAdmin) {
      try {
        await saveCloudCategory({ ...cat, imageUrl }, categories);
        ok = true;
      } catch {
        notify('Could not update category photo in Cloud Firestore.');
        return;
      }
    }

    if (backendMode === 'express' && token) {
      try {
        const res = await fetch(`/api/admin/categories/${cat.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ imageUrl }),
        });
        if (res.ok) ok = true;
      } catch {
        // Ignore if Cloud already saved
      }
    }

    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(`${cat.name} category photo updated live.`);
    } else {
      notify('Could not update category photo.');
    }
  };

  const quickSaveProductPhoto = async (product: Product, imageUrl: string) => {
    let ok = false;
    if (isCloudAdmin) {
      try {
        await saveCloudProduct({ ...product, imageUrl }, products);
        ok = true;
      } catch {
        notify('Could not update product photo in Cloud Firestore.');
        return;
      }
    }

    if (backendMode === 'express' && token) {
      try {
        const res = await fetch(`/api/admin/products/${product.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ imageUrl }),
        });
        if (res.ok) ok = true;
      } catch {
        // Ignore if Cloud already saved
      }
    }

    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(`${product.name} photo updated live.`);
    } else {
      notify('Could not update product photo.');
    }
  };

  const quickSaveCataloguePhoto = async (item: CatalogueItem, imageUrl: string) => {
    let ok = false;
    if (isCloudAdmin) {
      try {
        await saveCloudCatalogueItem({ ...item, imageUrl }, catalogue);
        ok = true;
      } catch {
        notify('Could not update lookbook photo in Cloud Firestore.');
        return;
      }
    }

    if (backendMode === 'express' && token) {
      try {
        const res = await fetch(`/api/admin/catalogue/${item.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ imageUrl }),
        });
        if (res.ok) ok = true;
      } catch {
        // Ignore if Cloud already saved
      }
    }

    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(`${item.title} lookbook photo updated live.`);
    } else {
      notify('Could not update lookbook photo.');
    }
  };

  // Category CRUD
  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      name: catItemName,
      slug: catItemSlug || catItemName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      subtitle: catItemSubtitle,
      description: catItemDesc,
      imageUrl: catItemImage,
      displayOrder: Number(catItemOrder || 0),
    };

    let ok = false;
    if (isCloudAdmin) {
      try {
        await saveCloudCategory(
          editingCategory ? { ...payload, id: editingCategory.id } : payload,
          categories
        );
        ok = true;
      } catch {
        notify('Could not save category to Cloud Firestore.');
        return;
      }
    }

    if (backendMode === 'express' && token) {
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
          ok = true;
        } else if (!isCloudAdmin) {
          const err = await res.json();
          notify(err.error || 'Could not save category.');
          return;
        }
      } catch {
        if (!ok) {
          notify('Could not save category.');
          return;
        }
      }
    }

    if (ok) {
      setCategoryModalOpen(false);
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(editingCategory ? 'Category updated live.' : 'Category created live.');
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
    let ok = false;
    if (isCloudAdmin) {
      await deleteCloudCategory(id);
      ok = true;
    }
    if (backendMode === 'express' && token) {
      try {
        const res = await fetch(`/api/admin/categories/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) ok = true;
      } catch {
        // Ignore if Cloud deleted
      }
    }
    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify('Category deleted.');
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

    let ok = false;
    if (isCloudAdmin) {
      try {
        await saveCloudProduct(
          editingProduct ? { ...payload, id: editingProduct.id } : payload,
          products
        );
        ok = true;
      } catch {
        notify('Could not save product to Cloud Firestore.');
        return;
      }
    }

    if (backendMode === 'express' && token) {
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
          ok = true;
        } else if (!isCloudAdmin) {
          const err = await res.json();
          notify(err.error || 'Could not save product.');
          return;
        }
      } catch {
        if (!ok) {
          notify('Could not save product.');
          return;
        }
      }
    }

    if (ok) {
      setProductModalOpen(false);
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(editingProduct ? 'Product updated live.' : 'Product added live.');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    let ok = false;
    if (isCloudAdmin) {
      await deleteCloudProduct(id);
      ok = true;
    }
    if (backendMode === 'express' && token) {
      try {
        const res = await fetch(`/api/admin/products/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) ok = true;
      } catch {
        // Ignore if Cloud already removed
      }
    }
    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify('Product removed.');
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
    if (!settingsForm) return;
    let ok = false;
    if (isCloudAdmin) {
      try {
        await saveCloudSettings(settingsForm);
        ok = true;
      } catch {
        notify('Failed to publish settings to Cloud Firestore.');
        return;
      }
    }

    if (backendMode === 'express' && token) {
      try {
        const res = await fetch('/api/admin/settings', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(settingsForm),
        });
        if (res.ok) ok = true;
      } catch {
        // Non-fatal if Cloud saved
      }
    }

    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify('Storefront logo, history, and all settings published live to Cloud.');
    } else {
      notify('Failed to save settings.');
    }
  };

  const handleSaveBranch = async (e: FormEvent) => {
    e.preventDefault();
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
    let ok = false;
    if (isCloudAdmin) {
      await saveCloudBranch(editingBranch ? { ...payload, id: editingBranch.id } : payload, branches);
      ok = true;
    }

    if (backendMode === 'express' && token) {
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
        if (res.ok) ok = true;
      } catch {
        // Ignore if Cloud saved
      }
    }

    if (ok) {
      setBranchModalOpen(false);
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(editingBranch ? 'Branch updated live.' : 'Branch added live.');
    }
  };

  const handleDeleteBranch = async (id: number) => {
    let ok = false;
    if (isCloudAdmin) {
      await deleteCloudBranch(id);
      ok = true;
    }
    if (backendMode === 'express' && token) {
      try {
        const res = await fetch(`/api/admin/branches/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) ok = true;
      } catch {
        // Ignore
      }
    }
    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify('Branch deleted.');
    }
  };

  const handleSaveCatalogueItem = async (e: FormEvent) => {
    e.preventDefault();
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
    let ok = false;
    if (isCloudAdmin) {
      await saveCloudCatalogueItem(editingCat ? { ...payload, id: editingCat.id } : payload, catalogue);
      ok = true;
    }

    if (backendMode === 'express' && token) {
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
        if (res.ok) ok = true;
      } catch {
        // Ignore
      }
    }

    if (ok) {
      setCatModalOpen(false);
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify(editingCat ? 'Catalogue fabric updated live.' : 'Catalogue fabric added live.');
    }
  };

  const handleDeleteCatalogue = async (id: number) => {
    let ok = false;
    if (isCloudAdmin) {
      await deleteCloudCatalogueItem(id);
      ok = true;
    }
    if (backendMode === 'express' && token) {
      try {
        const res = await fetch(`/api/admin/catalogue/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) ok = true;
      } catch {
        // Ignore
      }
    }
    if (ok) {
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify('Catalogue item deleted.');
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

  const handleToggleReview = async (id: number, isPublished: boolean) => {
    const target = reviews.find((r) => r.id === id);
    if (isCloudAdmin && target?.firestoreDocId) {
      await moderateCloudReview(target.firestoreDocId, isPublished);
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      return;
    }

    if (backendMode === 'cloud') {
      notify('Built-in sample reviews stay visible by default.');
      return;
    }

    if (token) {
      const res = await fetch(`/api/admin/reviews/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isPublished }),
      });
      if (res.ok) {
        await loadAdminOverview(token);
        onStorefrontDataChanged();
      }
    }
  };

  const handleDeleteReview = async (id: number) => {
    const target = reviews.find((r) => r.id === id);
    if (isCloudAdmin && target?.firestoreDocId) {
      await deleteCloudReview(target.firestoreDocId);
      await loadAdminOverview(token || 'cloud');
      onStorefrontDataChanged();
      notify('Review removed.');
      return;
    }

    if (backendMode === 'cloud') {
      notify('Built-in sample reviews cannot be removed from Cloud view.');
      return;
    }

    if (token) {
      const res = await fetch(`/api/admin/reviews/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await loadAdminOverview(token);
        onStorefrontDataChanged();
        notify('Review removed.');
      }
    }
  };

  // Auth Gate Screen
  if (!isAuthenticated) {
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

          {!authStatus.loaded || backendMode === 'detecting' || !authReady ? (
            <p className="text-sm text-[#6C757D] py-6">Checking admin security status...</p>
          ) : (
            <div className="space-y-5">
              {/* Primary Cloud Google Super Admin Sign-In (works everywhere: Dev, Shared, Vercel) */}
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8B1E24]">
                    Cloud Super Admin
                  </p>
                  <h1 className="font-serif text-2xl font-semibold text-[#1E1E24] mt-1">
                    Admin Sign In
                  </h1>
                  <p className="text-xs text-[#6C757D] mt-1.5 leading-relaxed">
                    Sign in with Google Super Admin so logo, website photos, categories, and
                    products save permanently to Cloud Firestore across all browsers and live URLs.
                  </p>
                </div>

                {cloudAuthError && (
                  <p className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {cloudAuthError}
                  </p>
                )}

                {firebaseUser && !isCloudAdmin ? (
                  <div className="space-y-3">
                    <p className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      Signed in as <strong>{firebaseUser.email}</strong>, which does not have Super
                      Admin access.
                    </p>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="w-full py-3 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-[0.14em]"
                    >
                      Switch Google Account
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="w-full py-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em]"
                  >
                    Sign In with Google (Cloud Sync — Recommended)
                  </button>
                )}
              </div>

              {backendMode === 'express' && (
                <>
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-neutral-200" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6C757D]">
                      Or Local Server Password
                    </span>
                    <div className="h-px flex-1 bg-neutral-200" />
                  </div>

                  {!authStatus.configured ? (
                    <form onSubmit={handleBootstrap} className="space-y-3">
                      {authError && (
                        <p className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                          {authError}
                        </p>
                      )}
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                          New Server Password
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Minimum 8 characters"
                          className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                          Confirm Password
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={confirmPasswordInput}
                          onChange={(e) => setConfirmPasswordInput(e.target.value)}
                          placeholder="Repeat password"
                          className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full py-2.5 bg-[#1E1E24] hover:bg-[#34343D] text-white text-xs font-bold uppercase tracking-[0.14em]"
                      >
                        {authBusy ? 'Configuring...' : 'Create Server Password'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleLogin} className="space-y-3">
                      {authError && (
                        <p className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                          {authError}
                        </p>
                      )}
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                          Local Server Password
                        </label>
                        <input
                          type="password"
                          required
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Enter admin password"
                          className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full py-2.5 bg-[#1E1E24] hover:bg-[#34343D] text-white text-xs font-bold uppercase tracking-[0.14em]"
                      >
                        {authBusy ? 'Verifying...' : 'Sign In with Password'}
                      </button>
                    </form>
                  )}
                </>
              )}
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
              if (firebaseUser) {
                void signOutUser();
              }
              setToken('');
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

            {isCloudAdmin ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                  Cloud Database Connected ({firebaseUser?.email})
                </span>
                <button
                  type="button"
                  disabled={syncingCloud || !settingsForm}
                  onClick={() => void handleSyncAllToCloud()}
                  className="px-3 py-1.5 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                >
                  {syncingCloud ? 'Syncing...' : 'Sync All to Cloud DB'}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-900">
                  Local Mode Only · Connect Google Admin to sync across browsers
                </span>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="px-3 py-1.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-[11px] font-bold uppercase tracking-wider"
                >
                  Connect Cloud DB
                </button>
              </div>
            )}
          </div>
        </header>

        <div className="p-6 lg:p-8 flex-1 space-y-6">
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
                                            },
                                            slot.key === 'logoUrl'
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
                                  handleImageFileUpload(
                                    e,
                                    (url) =>
                                      setSettingsForm((s) => (s ? { ...s, logoUrl: url } : s)),
                                    true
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
                                onClick={() => handleToggleReview(rev.id, !rev.isPublished)}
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
                                onClick={() => handleDeleteReview(rev.id)}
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
