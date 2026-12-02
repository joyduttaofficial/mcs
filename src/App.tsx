import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AboutPage,
  ContactPage,
  ExchangePolicyModal,
  OrderTrackModal,
  QuickViewModal,
  WishlistDrawer,
} from './components/AboutContactPages';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthAccountModal } from './components/AuthAccountModal';
import { BranchesPage } from './components/BranchesPage';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { CataloguePage } from './components/CataloguePage';
import { Footer } from './components/Footer';
import { Header, type AppRoute } from './components/Header';
import { HomePage } from './components/HomePage';
import { ProductDetailPage } from './components/ProductDetailPage';
import { ShopPage } from './components/ShopPage';
import { useAuth } from './contexts/AuthContext';
import {
  DEFAULT_BRANCHES,
  DEFAULT_CATALOGUE,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_REVIEWS,
  DEFAULT_STOREFRONT_SETTINGS,
} from './data/defaultStorefront';
import { isJsonResponse, loadCloudStorefront } from './services/cloudStorefront';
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

  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>([]);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);

  const { user, cloudWishlistIds, syncWishlistToggle } = useAuth();
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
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
        };
        return data && data.settings ? data : null;
      })(),
      loadCloudStorefront(),
    ]);

    const expressData = expressRes.status === 'fulfilled' ? expressRes.value : null;
    const cloudData = cloudRes.status === 'fulfilled' ? cloudRes.value : null;

    const settingsVal = cloudData?.hasCloudSettings
      ? cloudData.settings
      : expressData?.settings || DEFAULT_STOREFRONT_SETTINGS;

    const categoriesVal = cloudData?.hasCloudCategories
      ? cloudData.categories
      : expressData?.categories?.length
        ? expressData.categories
        : DEFAULT_CATEGORIES;

    const productsVal = cloudData?.hasCloudProducts
      ? cloudData.products
      : expressData?.products?.length
        ? expressData.products
        : DEFAULT_PRODUCTS;

    const branchesVal = cloudData?.hasCloudBranches
      ? cloudData.branches
      : expressData?.branches?.length
        ? expressData.branches
        : DEFAULT_BRANCHES;

    const catalogueVal = cloudData?.hasCloudCatalogue
      ? cloudData.catalogue
      : expressData?.catalogue?.length
        ? expressData.catalogue
        : DEFAULT_CATALOGUE;

    const seenReviewKeys = new Set<string>();
    const mergedReviews: CustomerReview[] = [];
    const pushReview = (r: CustomerReview) => {
      const key = `${r.customerName}::${r.title}::${r.comment}`;
      if (seenReviewKeys.has(key)) return;
      seenReviewKeys.add(key);
      mergedReviews.push(r);
    };

    if (cloudData?.hasCloudReviews) {
      cloudData.reviews.forEach(pushReview);
    }
    if (expressData?.reviews?.length) {
      expressData.reviews.forEach(pushReview);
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

  const effectiveWishlistIds = user ? cloudWishlistIds : wishlistIds;

  const handleToggleWishlist = (productId: number) => {
    const product = products.find((p) => p.id === productId);
    const currentlySaved = effectiveWishlistIds.includes(productId);
    if (user && product) {
      void syncWishlistToggle(product, currentlySaved);
      return;
    }
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleReviewSubmitted = (newReview: CustomerReview) => {
    setReviews((prev) => [newReview, ...prev]);
  };

  if (route === 'admin') {
    return (
      <AdminDashboard
        onExitAdmin={() => navigate('home')}
        onStorefrontDataChanged={loadStorefront}
      />
    );
  }

  if (!settings) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="border-2 border-[#1E1E24] px-6 py-3 animate-pulse">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#1E1E24]">
            MODERN CLOTH STORE
          </span>
        </div>
      </div>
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
        onOpenTrackOrder={() => setTrackOrderOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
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
      {!settings.showcaseOnlyMode && (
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

      <QuickViewModal
        product={quickViewProduct}
        showcaseOnlyMode={settings.showcaseOnlyMode}
        onClose={() => setQuickViewProduct(null)}
        onAddToCart={(p, sz) => handleAddToCart(p, sz)}
        onInquireProduct={(p, sz) => handleInquireProduct(p, sz)}
        onOpenFullDetails={(p) => navigate('product', { product: p })}
      />

      <ExchangePolicyModal
        open={exchangePolicyOpen}
        policyText={settings.exchangePolicyText}
        onClose={() => setExchangePolicyOpen(false)}
      />

      <OrderTrackModal open={trackOrderOpen} onClose={() => setTrackOrderOpen(false)} />

      <AuthAccountModal
        open={accountModalOpen}
        savedCount={effectiveWishlistIds.length}
        onClose={() => setAccountModalOpen(false)}
        onOpenAdmin={() => navigate('admin')}
      />
    </div>
  );
}
