import { useState, type FormEvent } from 'react';
import {
  ChevronDown,
  Heart,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { CategoryItem, ProductCategory } from '../types/store';

export type AppRoute =
  | 'home'
  | 'shop'
  | 'new-arrivals'
  | 'product'
  | 'branches'
  | 'catalogue'
  | 'about'
  | 'contact'
  | 'admin';

interface HeaderProps {
  brandName: string;
  logoUrl: string;
  logoHeightPx: number;
  showcaseOnlyMode: boolean;
  categories: CategoryItem[];
  currentRoute: AppRoute;
  cartCount: number;
  wishlistCount: number;
  searchQuery: string;
  onSearchSubmit: (query: string) => void;
  onNavigate: (
    route: AppRoute,
    options?: { category?: ProductCategory | 'all'; subject?: string }
  ) => void;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenTrackOrder: () => void;
  onOpenAccount: () => void;
}

export function Header({
  brandName,
  logoUrl,
  logoHeightPx,
  showcaseOnlyMode,
  categories,
  currentRoute,
  cartCount,
  wishlistCount,
  searchQuery,
  onSearchSubmit,
  onNavigate,
  onOpenCart,
  onOpenWishlist,
  onOpenTrackOrder,
  onOpenAccount,
}: HeaderProps) {
  const { user, profile, signOutUser } = useAuth();
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [productsMenuOpen, setProductsMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const handleSearchForm = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit(localSearch);
    setMobileMenuOpen(false);
  };

  const navLinkClass = (active: boolean) =>
    `text-[12px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors duration-150 ${
      active
        ? 'text-[#8B1E24] border-[#8B1E24]'
        : 'text-[#1E1E24] border-transparent hover:text-[#8B1E24]'
    }`;

  const safeHeight = Math.min(80, Math.max(30, logoHeightPx || 48));

  return (
    <header className="bg-white border-b border-neutral-200 sticky top-0 z-40">
      {/* Top Row: Search Left — Auto-Adjusting Logo Center — Account/Wishlist/Action Right */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 min-h-[68px] py-2 flex items-center justify-between gap-4">
        {/* Left: Minimal Search Bar (Desktop) + Mobile Menu Trigger */}
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 -ml-2 text-[#1E1E24] hover:text-[#8B1E24] transition-colors"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <form
            onSubmit={handleSearchForm}
            className="hidden md:flex items-center w-full max-w-[260px] border-b border-neutral-300 focus-within:border-[#8B1E24] transition-colors pb-1"
          >
            <Search className="w-4 h-4 text-[#6C757D] shrink-0 mr-2" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search fabrics, suits, shirts..."
              aria-label="Search store"
              className="w-full text-xs text-[#1E1E24] placeholder:text-[#6C757D] bg-transparent focus:outline-none"
            />
          </form>
        </div>

        {/* Center: Auto-Adjusting Custom Logo or Boxed Rectangular Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E24] flex items-center justify-center"
        >
          {logoUrl && !logoError ? (
            <div className="flex items-center justify-center px-2 py-0.5">
              <img
                src={logoUrl}
                alt={brandName}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                style={{ maxHeight: `${safeHeight}px` }}
                className="w-auto max-w-[180px] sm:max-w-[240px] object-contain block"
              />
            </div>
          ) : (
            <div className="border-2 border-[#1E1E24] group-hover:border-[#8B1E24] transition-colors px-3.5 py-1.5 sm:px-5 sm:py-2 bg-white">
              <span className="block font-sans text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-[#1E1E24] group-hover:text-[#8B1E24] whitespace-nowrap">
                {brandName.toUpperCase()}
              </span>
            </div>
          )}
        </button>

        {/* Right: Account, Wishlist, and Inquiry / Cart */}
        <div className="flex items-center justify-end gap-2 sm:gap-4 flex-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((v) => !v)}
              className="p-2 text-[#1E1E24] hover:text-[#8B1E24] transition-colors flex items-center gap-1.5"
              aria-label="Account and Admin Menu"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={profile?.displayName || user.displayName || 'Patron'}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover border border-neutral-300"
                />
              ) : (
                <User className="w-5 h-5" />
              )}
              <span className="hidden xl:inline text-xs font-medium uppercase tracking-wider whitespace-nowrap max-w-[110px] truncate">
                {user ? (profile?.displayName || user.displayName || 'Account').split(' ')[0] : 'Sign In'}
              </span>
            </button>
            {accountMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setAccountMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 mt-2 w-56 bg-white border border-neutral-200 shadow-lg py-1.5 z-20">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenAccount();
                    }}
                    className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#1E1E24] hover:bg-[#F8F9FA] hover:text-[#8B1E24] flex items-center gap-2 border-b border-neutral-100"
                  >
                    {user ? (
                      <>
                        <User className="w-3.5 h-3.5 text-[#8B1E24]" />
                        <span>My Patron Account</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-3.5 h-3.5 text-[#8B1E24]" />
                        <span>Sign In / Register</span>
                      </>
                    )}
                  </button>
                  {!showcaseOnlyMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onOpenTrackOrder();
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-medium text-[#1E1E24] hover:bg-[#F8F9FA] hover:text-[#8B1E24]"
                    >
                      Track My Order
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onNavigate('about');
                    }}
                    className="w-full text-left px-4 py-2.5 text-xs font-medium text-[#1E1E24] hover:bg-[#F8F9FA] hover:text-[#8B1E24]"
                  >
                    Our History &amp; Craft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onNavigate('admin');
                    }}
                    className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#8B1E24] hover:bg-[#F8F9FA] border-t border-neutral-100"
                  >
                    Super Admin Settings
                  </button>
                  {user && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void signOutUser();
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-medium text-[#6C757D] hover:bg-[#F8F9FA] hover:text-[#1E1E24] border-t border-neutral-100 flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenWishlist}
            className="relative p-2 text-[#1E1E24] hover:text-[#8B1E24] transition-colors"
            aria-label="Open saved items"
          >
            <Heart className="w-5 h-5" />
            {wishlistCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[17px] h-[17px] px-1 bg-[#1E1E24] text-white text-[10px] font-semibold tabular-nums flex items-center justify-center">
                {wishlistCount}
              </span>
            )}
          </button>

          {showcaseOnlyMode ? (
            <button
              type="button"
              onClick={() =>
                onNavigate('contact', { subject: 'Showroom Visit & Product Details Inquiry' })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#8B1E24] hover:bg-[#72161B] text-white text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Inquire</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCart}
              className="relative p-2 text-[#1E1E24] hover:text-[#8B1E24] transition-colors"
              aria-label="Open shopping cart"
            >
              <ShoppingBag className="w-5 h-5" />
              <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 bg-[#8B1E24] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {cartCount}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Row: Centered Desktop Navigation */}
      <nav
        aria-label="Primary Navigation"
        className="hidden lg:block border-t border-neutral-100 bg-white"
      >
        <div className="max-w-[1280px] mx-auto px-6 flex items-center justify-center gap-7 h-11">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={navLinkClass(currentRoute === 'home')}
          >
            HOME
          </button>

          <button
            type="button"
            onClick={() => onNavigate('shop', { category: 'all' })}
            className={navLinkClass(currentRoute === 'shop' || currentRoute === 'product')}
          >
            OUR PRODUCTS
          </button>

          <button
            type="button"
            onClick={() => onNavigate('branches')}
            className={navLinkClass(currentRoute === 'branches')}
          >
            BRANCHES
          </button>

          <div
            className="relative"
            onMouseEnter={() => setProductsMenuOpen(true)}
            onMouseLeave={() => setProductsMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => setProductsMenuOpen((v) => !v)}
              className={`${navLinkClass(false)} inline-flex items-center gap-1`}
            >
              CATEGORY
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {productsMenuOpen && (
              <div className="absolute left-0 top-full w-52 bg-white border border-neutral-200 shadow-lg py-2 z-30">
                <button
                  type="button"
                  onClick={() => {
                    setProductsMenuOpen(false);
                    onNavigate('shop', { category: 'all' });
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#8B1E24] hover:bg-[#F8F9FA] border-b border-neutral-100"
                >
                  All Categories
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setProductsMenuOpen(false);
                      onNavigate('shop', { category: cat.slug });
                    }}
                    className="w-full text-left px-4 py-2 text-xs font-medium uppercase tracking-wider text-[#1E1E24] hover:bg-[#F8F9FA] hover:text-[#8B1E24]"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('about')}
            className={navLinkClass(currentRoute === 'about')}
          >
            ABOUT
          </button>

          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className={navLinkClass(currentRoute === 'contact')}
          >
            CONTACT
          </button>
        </div>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-neutral-200 bg-white px-4 py-4 space-y-3">
          <form
            onSubmit={handleSearchForm}
            className="flex items-center border border-neutral-300 px-3 py-2"
          >
            <Search className="w-4 h-4 text-[#6C757D] mr-2" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search fabrics, suits, shirts..."
              className="w-full text-sm text-[#1E1E24] focus:outline-none"
            />
          </form>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {(
              [
                { label: 'Home', route: 'home' },
                { label: 'All Products', route: 'shop' },
                { label: 'Catalogue', route: 'catalogue' },
                { label: 'New Arrivals', route: 'new-arrivals' },
                { label: 'Branches', route: 'branches' },
                { label: 'About & History', route: 'about' },
                { label: 'Contact', route: 'contact' },
                { label: 'Super Admin', route: 'admin' },
              ] as const
            ).map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate(item.route, item.route === 'shop' ? { category: 'all' } : undefined);
                }}
                className="text-left px-3 py-2.5 text-xs font-semibold uppercase tracking-wider bg-[#F8F9FA] text-[#1E1E24] hover:text-[#8B1E24]"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="pt-2 border-t border-neutral-100 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('shop', { category: cat.slug });
                }}
                className="text-xs font-medium uppercase tracking-wider px-3 py-1.5 border border-neutral-200 text-[#6C757D] hover:text-[#8B1E24]"
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
