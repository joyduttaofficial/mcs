import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Footer } from './components/Footer';
import { Header, type AppRoute } from './components/Header';
import { HomePage } from './components/HomePage';

const AboutPage = lazy(() =>
  import('./components/AboutContactPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./components/AboutContactPages').then((m) => ({ default: m.ContactPage }))
);
const ExchangePolicyModal = lazy(() =>
  import('./components/AboutContactPages').then((m) => ({ default: m.ExchangePolicyModal }))
);
const OrderTrackModal = lazy(() =>
  import('./components/AboutContactPages').then((m) => ({ default: m.OrderTrackModal }))
);
const QuickViewModal = lazy(() =>
  import('./components/AboutContactPages').then((m) => ({ default: m.QuickViewModal }))
);
const WishlistDrawer = lazy(() =>
  import('./components/AboutContactPages').then((m) => ({ default: m.WishlistDrawer }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const BranchesPage = lazy(() =>
  import('./components/BranchesPage').then((m) => ({ default: m.BranchesPage }))
);
const CartCheckoutDrawer = lazy(() =>
  import('./components/CartCheckoutDrawer').then((m) => ({ default: m.CartCheckoutDrawer }))
);
const CataloguePage = lazy(() =>
  import('./components/CataloguePage').then((m) => ({ default: m.CataloguePage }))
);
const ProductDetailPage = lazy(() =>
  import('./components/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const ShopPage = lazy(() =>
  import('./components/ShopPage').then((m) => ({ default: m.ShopPage }))
);
import {
  DEFAULT_BRANCHES,
  DEFAULT_CATALOGUE,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_REVIEWS,
  DEFAULT_STOREFRONT_SETTINGS,
} from './data/defaultStorefront';
import {
  isJsonResponse,
  loadCloudStorefront,
  type StorefrontSyncMeta,
} from './services/cloudStorefront';
import type {
  Branch,
  CartItem,
  CatalogueItem,
  CategoryItem,
  CustomerReview,
  Product,
  ProductCategory,
  SiteSettings,
} from './types/store';

function parsePathToRoute(pathname: string): AppRoute {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/shop')) return 'shop';
  if (pathname.startsWith('/new-arrivals')) return 'new-arrivals';
  if (pathname.startsWith('/branches')) return 'branches';
  if (pathname.startsWith('/catalogue')) return 'catalogue';
  if (pathname.startsWith('/about')) return 'about';
  if (pathname.startsWith('/contact')) return 'contact';
  if (pathname.startsWith('/product')) return 'product';
  return 'home';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parsePathToRoute(window.location.pathname)
  );
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [contactInitialSubject, setContactInitialSubject] = useState<string>('');

  const [settings, setSettings] = useState<SiteSettings>(() => ({
    ...DEFAULT_STOREFRONT_SETTINGS,
  }));
  const [categories, setCategories] = useState<CategoryItem[]>(() => [...DEFAULT_CATEGORIES]);
  const [products, setProducts] = useState<Product[]>(() => [...DEFAULT_PRODUCTS]);
  const [branches, setBranches] = useState<Branch[]>(() => [...DEFAULT_BRANCHES]);
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>(() => [...DEFAULT_CATALOGUE]);
  const [reviews, setReviews] = useState<CustomerReview[]>(() => [...DEFAULT_REVIEWS]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);

  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [exchangePolicyOpen, setExchangePolicyOpen] = useState(false);
  const [trackOrderOpen, setTrackOrderOpen] = useState(false);

  const applyStorefrontData = useCallback(
    (data: {
      settings: SiteSettings;
      categories: CategoryItem[];
      products: Product[];
      branches: Branch[];
      catalogue: CatalogueItem[];
      reviews: CustomerReview[];
    }) => {
      setSettings(data.settings);
      setCategories(data.categories);
      setProducts(data.products);
      setBranches(data.branches);
      setCatalogue(data.catalogue);
      setReviews(data.reviews);

      if (window.location.pathname.startsWith('/product/')) {
        const slug = decodeURIComponent(window.location.pathname.replace('/product/', '').trim());
        const found = data.products.find(
          (p) => p.slug === slug || String(p.id) === slug
        );
        if (found) setActiveProduct(found);
      }
    },
    []
  );

  const loadStorefront = useCallback(async () => {
    const [expressRes, cloudRes] = await Promise.allSettled([
      (async () => {
        const res = await fetch('/api/storefront', { cache: 'no-store' });
        if (!isJsonResponse(res)) return null;
        const data = (await res.json()) as {
          settings?: SiteSettings;
          categories?: CategoryItem[];
          products?: Product[];
          branches?: Branch[];
          catalogue?: CatalogueItem[];
          reviews?: CustomerReview[];
          syncMeta?: StorefrontSyncMeta;
        };
        return data && data.settings ? data : null;
      })(),
      loadCloudStorefront(),
    ]);

    const expressData = expressRes.status === 'fulfilled' ? expressRes.value : null;
    const cloudData = cloudRes.status === 'fulfilled' ? cloudRes.value : null;

    const localEditMs = expressData?.syncMeta?.localEditAt
      ? Date.parse(expressData.syncMeta.localEditAt)
      : 0;
    const cloudSettingsMs = cloudData?.settingsUpdatedAtIso
      ? Date.parse(cloudData.settingsUpdatedAtIso)
      : 0;
    const expressHasFresherUnsyncedEdit = Boolean(
      expressData?.syncMeta?.hasUnsyncedLocalEdits &&
        localEditMs > 0 &&
        (!cloudSettingsMs || localEditMs > cloudSettingsMs + 15000)
    );
    const preferCloud = !expressHasFresherUnsyncedEdit;

    const settingsVal =
      preferCloud && cloudData?.hasCloudSettings
        ? cloudData.settings
        : expressData?.settings
          ? expressData.settings
          : cloudData?.hasCloudSettings
            ? cloudData.settings
            : DEFAULT_STOREFRONT_SETTINGS;

    const categoriesVal =
      preferCloud && cloudData?.hasCloudCategories
        ? cloudData.categories
        : expressData?.categories?.length
          ? expressData.categories
          : cloudData?.hasCloudCategories
            ? cloudData.categories
            : DEFAULT_CATEGORIES;

    const productsVal =
      preferCloud && cloudData?.hasCloudProducts
        ? cloudData.products
        : expressData?.products?.length
          ? expressData.products
          : cloudData?.hasCloudProducts
            ? cloudData.products
            : DEFAULT_PRODUCTS;

    const branchesVal =
      preferCloud && cloudData?.hasCloudBranches
        ? cloudData.branches
        : expressData?.branches?.length
          ? expressData.branches
          : cloudData?.hasCloudBranches
            ? cloudData.branches
            : DEFAULT_BRANCHES;

    const catalogueVal =
      preferCloud && cloudData?.hasCloudCatalogue
        ? cloudData.catalogue
        : expressData?.catalogue?.length
          ? expressData.catalogue
          : cloudData?.hasCloudCatalogue
            ? cloudData.catalogue
            : DEFAULT_CATALOGUE;

    const seenReviewKeys = new Set<string>();
    const mergedReviews: CustomerReview[] = [];
    const pushReview = (r: CustomerReview) => {
      const key = `${r.customerName}::${r.title}::${r.comment}`;
      if (seenReviewKeys.has(key)) return;
      seenReviewKeys.add(key);
      mergedReviews.push(r);
    };

    if (preferCloud && cloudData?.hasCloudReviews) {
      cloudData.reviews.forEach(pushReview);
      if (expressData?.reviews?.length) {
        expressData.reviews.forEach(pushReview);
      }
    } else {
      if (expressData?.reviews?.length) {
        expressData.reviews.forEach(pushReview);
      }
      if (cloudData?.hasCloudReviews) {
        cloudData.reviews.forEach(pushReview);
      }
    }
    if (mergedReviews.length === 0) {
      DEFAULT_REVIEWS.forEach(pushReview);
    }

    applyStorefrontData({
      settings: settingsVal,
      categories: categoriesVal,
      products: productsVal,
      branches: branchesVal,
      catalogue: catalogueVal,
      reviews: mergedReviews,
    });
  }, [applyStorefrontData]);

  useEffect(() => {
    void loadStorefront();
  }, [loadStorefront]);

  useEffect(() => {
    const onPopState = () => {
      const next = parsePathToRoute(window.location.pathname);
      setRoute(next);
      if (next === 'product' && window.location.pathname.startsWith('/product/')) {
        const slug = decodeURIComponent(window.location.pathname.replace('/product/', '').trim());
        const found = products.find((p) => p.slug === slug || String(p.id) === slug);
        if (found) setActiveProduct(found);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [products]);

  useEffect(() => {
    const routeMeta: Record<AppRoute, { title: string; description: string }> = {
      home: {
        title: `${settings.brandName} — Fabrics & Family Fashion Since 1983`,
        description:
          "Explore Jashore's trusted fabric & family fashion destination since 1983. Shop unstitched fabrics, sarees, panjabis, suiting & bespoke tailoring.",
      },
      shop: {
        title: `Collections | ${settings.brandName}`,
        description:
          'Browse unstitched fabrics, fine suiting, Egyptian cotton shirting, sarees, panjabis, and tailored menswear at Modern Cloth Store.',
      },
      'new-arrivals': {
        title: `New Arrivals | ${settings.brandName}`,
        description:
          'Explore the latest festive sarees, seasonal panjabis, and fresh fabric weaves at Modern Cloth Store Jashore.',
      },
      catalogue: {
        title: `Fabric Archive & Swatch Book | ${settings.brandName}`,
        description:
          'Compare suiting and shirting fabric weights, fiber compositions, weaves, and per-meter pricing at Modern Cloth Store.',
      },
      branches: {
        title: `Showrooms & Branches | ${settings.brandName}`,
        description:
          'Visit Modern Cloth Store showrooms in Jashore for authentic fabrics, ready-to-wear fashion, and bespoke tailoring.',
      },
      about: {
        title: `Our Legacy Since 1983 | ${settings.brandName}`,
        description:
          'Discover how Modern Cloth Store grew from a 1983 Jashore roadside stall founded by Mr. Bishanatha Dutta into the region’s premier fabric house.',
      },
      contact: {
        title: `Contact & Showroom Appointments | ${settings.brandName}`,
        description:
          'Contact Modern Cloth Store in Jashore for bespoke tailoring appointments, fabric inquiries, and bridal or bulk orders.',
      },
      product: activeProduct
        ? {
            title: `${activeProduct.name} | ${settings.brandName}`,
            description:
              activeProduct.description.slice(0, 155) ||
              `${activeProduct.name} — ${activeProduct.fabricType} available at Modern Cloth Store.`,
          }
        : {
            title: `Fabric Details | ${settings.brandName}`,
            description:
              'Explore authentic fabric details, pricing, and bespoke tailoring options at Modern Cloth Store.',
          },
      admin: {
        title: `Storefront Admin | ${settings.brandName}`,
        description: 'Manage products, categories, branches, and media assets.',
      },
    };

    const meta = routeMeta[route] || routeMeta.home;
    document.title = meta.title;

    const setMetaTag = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    setMetaTag('meta[name="description"]', meta.description);
    setMetaTag('meta[property="og:title"]', meta.title);
    setMetaTag('meta[property="og:description"]', meta.description);
    setMetaTag('meta[name="twitter:title"]', meta.title);
    setMetaTag('meta[name="twitter:description"]', meta.description);

    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    setMetaTag('meta[property="og:url"]', canonicalUrl);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);
  }, [route, activeProduct, settings.brandName]);

  const navigate = (
    nextRoute: AppRoute,
    options?: { category?: ProductCategory | 'all'; product?: Product; subject?: string }
  ) => {
    if (options?.category !== undefined) {
      setSelectedCategory(options.category);
    }
    if (options?.product) {
      setActiveProduct(options.product);
    }
    if (options?.subject !== undefined) {
      setContactInitialSubject(options.subject);
    }

    const pathMap: Record<AppRoute, string> = {
      home: '/',
      shop: '/shop',
      'new-arrivals': '/new-arrivals',
      branches: '/branches',
      catalogue: '/catalogue',
      about: '/about',
      contact: '/contact',
      admin: '/admin',
      product: options?.product ? `/product/${options.product.slug}` : '/shop',
    };

    const nextPath = pathMap[nextRoute];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }

    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchSubmit = (query: string) => {
    setSearchQuery(query);
    setSelectedCategory('all');
    navigate('shop');
  };

  const handleAddToCart = (
    product: Product,
    size?: string,
    quantity = 1,
    tailoringNote = ''
  ) => {
    const chosenSize = size || product.sizes[0] || 'Standard';
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) =>
          i.product.id === product.id &&
          i.size === chosenSize &&
          (i.tailoringNote || '') === tailoringNote
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: Math.min(product.stock, updated[idx].quantity + quantity),
        };
        return updated;
      }
      return [...prev, { product, size: chosenSize, quantity, tailoringNote }];
    });
    setCartOpen(true);
  };

  const handleInquireProduct = (
    product: Product,
    selectedSize?: string,
    tailoringNote?: string
  ) => {
    const details = [
      `Product Inquiry: ${product.name} (${product.sku})`,
      selectedSize ? `Format: ${selectedSize}` : null,
      tailoringNote ? `Notes: ${tailoringNote}` : null,
    ]
      .filter(Boolean)
      .join(' — ');
    navigate('contact', { subject: details });
  };

  const handleUpdateCartQty = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item, idx) => {
          if (idx !== index) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return { ...item, quantity: Math.min(item.product.stock, nextQty) };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const handleRemoveCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  };

  const effectiveWishlistIds = wishlistIds;

  const handleToggleWishlist = (productId: number) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleReviewSubmitted = (newReview: CustomerReview) => {
    setReviews((prev) => [newReview, ...prev]);
  };

  if (route === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-white">
            <div className="border-2 border-[#1E1E24] px-6 py-3 animate-pulse">
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#1E1E24]">
                LOADING ADMIN
              </span>
            </div>
          </div>
        }
      >
        <AdminDashboard
          onExitAdmin={() => navigate('home')}
          onStorefrontDataChanged={loadStorefront}
        />
      </Suspense>
    );
  }

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const wishlistProducts = products.filter((p) => effectiveWishlistIds.includes(p.id));
  const relatedProducts = activeProduct
    ? products
        .filter((p) => p.id !== activeProduct.id && p.category === activeProduct.category)
        .slice(0, 4)
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#1E1E24]">
      <Header
        brandName={settings.brandName}
        logoUrl={settings.logoUrl}
        logoHeightPx={settings.logoHeightPx}
        showcaseOnlyMode={settings.showcaseOnlyMode}
        categories={categories}
        currentRoute={route}
        cartCount={cartCount}
        wishlistCount={effectiveWishlistIds.length}
        searchQuery={searchQuery}
        onSearchSubmit={handleSearchSubmit}
        onNavigate={(nextRoute, opts) => navigate(nextRoute, opts)}
        onOpenCart={() => setCartOpen(true)}
        onOpenWishlist={() => setWishlistOpen(true)}
      />

      <div className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${route}-${route === 'product' ? activeProduct?.id || 'none' : ''}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <Suspense
              fallback={
                <div className="min-h-[55vh] flex items-center justify-center bg-white">
                  <div className="border border-neutral-300 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#6C757D]">
                    Loading...
                  </div>
                </div>
              }
            >
              {route === 'home' && (
                <HomePage
                  settings={settings}
                  categories={categories}
                  products={products}
                  reviews={reviews}
                  wishlistIds={effectiveWishlistIds}
                  onToggleWishlist={handleToggleWishlist}
                  onNavigate={(nextRoute, opts) => navigate(nextRoute, opts)}
                  onOpenProduct={(product) => navigate('product', { product })}
                  onQuickView={(product) => setQuickViewProduct(product)}
                  onAddToCart={(product) => handleAddToCart(product)}
                  onReviewSubmitted={handleReviewSubmitted}
                />
              )}

              {(route === 'shop' || route === 'new-arrivals') && (
                <ShopPage
                  products={products}
                  categories={categories}
                  shopBannerImageUrl={settings.shopBannerImageUrl || settings.saleImageUrl}
                  showcaseOnlyMode={settings.showcaseOnlyMode}
                  selectedCategory={route === 'new-arrivals' ? 'all' : selectedCategory}
                  searchQuery={searchQuery}
                  newArrivalsOnly={route === 'new-arrivals'}
                  wishlistIds={effectiveWishlistIds}
                  onCategoryChange={(cat) => {
                    setSelectedCategory(cat);
                    if (route === 'new-arrivals') navigate('shop', { category: cat });
                  }}
                  onSearchChange={setSearchQuery}
                  onToggleWishlist={handleToggleWishlist}
                  onOpenProduct={(product) => navigate('product', { product })}
                  onQuickView={(product) => setQuickViewProduct(product)}
                  onAddToCart={(product) => handleAddToCart(product)}
                  onInquireProduct={(product) => handleInquireProduct(product)}
                />
              )}

              {route === 'product' && activeProduct && (
                <ProductDetailPage
                  product={activeProduct}
                  allProducts={products}
                  categories={categories}
                  relatedProducts={relatedProducts}
                  reviews={reviews}
                  showcaseOnlyMode={settings.showcaseOnlyMode}
                  wishlistIds={effectiveWishlistIds}
                  onToggleWishlist={handleToggleWishlist}
                  onBackToShop={() => navigate('shop')}
                  onOpenProduct={(product) => navigate('product', { product })}
                  onQuickView={(product) => setQuickViewProduct(product)}
                  onAddToCart={(p, sz, qty, note) => handleAddToCart(p, sz, qty, note)}
                  onInquireProduct={(p, sz, note) => handleInquireProduct(p, sz, note)}
                  onReviewSubmitted={handleReviewSubmitted}
                />
              )}

              {route === 'branches' && (
                <BranchesPage
                  branches={branches}
                  onBookAppointment={() =>
                    navigate('contact', { subject: 'In-Store Fitting & Tailoring Appointment' })
                  }
                />
              )}

              {route === 'catalogue' && (
                <CataloguePage
                  items={catalogue}
                  onShopCategory={(cat) => navigate('shop', { category: cat })}
                  onInquireFabric={(fabricTitle) =>
                    navigate('contact', { subject: `Fabric Swatch Request: ${fabricTitle}` })
                  }
                />
              )}

              {route === 'about' && (
                <AboutPage
                  settings={settings}
                  products={products}
                  reviews={reviews}
                  onNavigateShop={() => navigate('shop', { category: 'all' })}
                  onNavigateBranches={() => navigate('branches')}
                  onNavigateContact={() =>
                    navigate('contact', { subject: 'Bespoke Tailoring Consultation' })
                  }
                  onReviewSubmitted={handleReviewSubmitted}
                />
              )}

              {route === 'contact' && (
                <ContactPage
                  key={contactInitialSubject}
                  settings={settings}
                  initialSubject={contactInitialSubject}
                  products={products}
                  reviews={reviews}
                  onReviewSubmitted={handleReviewSubmitted}
                />
              )}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </div>

      <Footer
        settings={settings}
        onNavigate={(nextRoute, opts) => navigate(nextRoute, opts)}
        onOpenExchangePolicy={() => setExchangePolicyOpen(true)}
        onOpenTrackOrder={() => setTrackOrderOpen(true)}
      />

      {/* Drawers & Modals */}
      <Suspense fallback={null}>
        {!settings.showcaseOnlyMode && cartOpen && (
          <CartCheckoutDrawer
            open={cartOpen}
            items={cart}
            onClose={() => setCartOpen(false)}
            onUpdateQuantity={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={() => setCart([])}
            onOrderCreated={() => loadStorefront()}
          />
        )}

        {wishlistOpen && (
          <WishlistDrawer
            open={wishlistOpen}
            items={wishlistProducts}
            showcaseOnlyMode={settings.showcaseOnlyMode}
            onClose={() => setWishlistOpen(false)}
            onRemove={handleToggleWishlist}
            onAddToCart={(p) => handleAddToCart(p)}
            onInquireProduct={(p) => handleInquireProduct(p)}
            onOpenProduct={(p) => navigate('product', { product: p })}
          />
        )}

        {quickViewProduct && (
          <QuickViewModal
            product={quickViewProduct}
            showcaseOnlyMode={settings.showcaseOnlyMode}
            onClose={() => setQuickViewProduct(null)}
            onAddToCart={(p, sz) => handleAddToCart(p, sz)}
            onInquireProduct={(p, sz) => handleInquireProduct(p, sz)}
            onOpenFullDetails={(p) => navigate('product', { product: p })}
          />
        )}

        {exchangePolicyOpen && (
          <ExchangePolicyModal
            open={exchangePolicyOpen}
            policyText={settings.exchangePolicyText}
            onClose={() => setExchangePolicyOpen(false)}
          />
        )}

        {trackOrderOpen && (
          <OrderTrackModal open={trackOrderOpen} onClose={() => setTrackOrderOpen(false)} />
        )}
      </Suspense>
    </div>
  );
}
