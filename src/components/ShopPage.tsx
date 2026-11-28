import { useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CategoryItem, Product, ProductCategory } from '../types/store';
import { formatBDT, formatCategoryLabel } from '../utils/format';
import { ProductCard } from './ProductCard';

interface ShopPageProps {
  products: Product[];
  categories: CategoryItem[];
  showcaseOnlyMode?: boolean;
  selectedCategory: ProductCategory | 'all';
  searchQuery: string;
  newArrivalsOnly?: boolean;
  wishlistIds: number[];
  onCategoryChange: (category: ProductCategory | 'all') => void;
  onSearchChange: (q: string) => void;
  onToggleWishlist: (productId: number) => void;
  onOpenProduct: (product: Product) => void;
  onQuickView: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onInquireProduct: (product: Product) => void;
}

export function ShopPage({
  products,
  categories,
  showcaseOnlyMode = false,
  selectedCategory,
  searchQuery,
  newArrivalsOnly = false,
  wishlistIds,
  onCategoryChange,
  onSearchChange,
  onToggleWishlist,
  onOpenProduct,
  onQuickView,
  onAddToCart,
  onInquireProduct,
}: ShopPageProps) {
  const [maxPrice, setMaxPrice] = useState<number>(20000);
  const [selectedFabric, setSelectedFabric] = useState<string>('all');
  const [selectedSize, setSelectedSize] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'newest'>(
    newArrivalsOnly ? 'newest' : 'featured'
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const fabricOptions = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.fabricType.toLowerCase().includes('wool')) set.add('Wool');
      else if (p.fabricType.toLowerCase().includes('cotton')) set.add('Cotton');
      else if (p.fabricType.toLowerCase().includes('silk')) set.add('Silk');
      else if (p.fabricType.toLowerCase().includes('leather')) set.add('Leather');
      else if (p.fabricType.toLowerCase().includes('denim')) set.add('Denim');
      else set.add('Specialty');
    });
    return ['all', ...Array.from(set)];
  }, [products]);

  const sizeOptions = ['all', 'S', 'M', 'L', 'XL', 'XXL', '32', '34', '36', 'Custom Tailoring'];

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (newArrivalsOnly && !p.isNewArrival) return false;
      if (
        selectedCategory !== 'all' &&
        p.category.toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        return false;
      }
      const effectivePrice = p.discountPrice ?? p.price;
      if (effectivePrice > maxPrice) return false;
      if (q) {
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.fabricType.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (selectedFabric !== 'all') {
        if (!p.fabricType.toLowerCase().includes(selectedFabric.toLowerCase())) return false;
      }
      if (selectedSize !== 'all') {
        const matchesSize = p.sizes.some((s) =>
          s.toLowerCase().includes(selectedSize.toLowerCase())
        );
        if (!matchesSize) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') {
      sorted.sort((a, b) => (a.discountPrice ?? a.price) - (b.discountPrice ?? b.price));
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => (b.discountPrice ?? b.price) - (a.discountPrice ?? a.price));
    } else if (sortBy === 'newest') {
      sorted.sort((a, b) => Number(b.isNewArrival) - Number(a.isNewArrival) || b.id - a.id);
    } else {
      sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.id - a.id);
    }
    return sorted;
  }, [
    products,
    newArrivalsOnly,
    selectedCategory,
    maxPrice,
    searchQuery,
    selectedFabric,
    selectedSize,
    sortBy,
  ]);

  const resetFilters = () => {
    onCategoryChange('all');
    onSearchChange('');
    setMaxPrice(20000);
    setSelectedFabric('all');
    setSelectedSize('all');
  };

  const renderSidebar = () => (
    <div className="space-y-7">
      {/* Live Categories */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24] mb-3">
          Product Categories
        </h3>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => onCategoryChange('all')}
            className={`w-full text-left px-3 py-2 text-sm transition-colors flex items-center justify-between ${
              selectedCategory === 'all'
                ? 'bg-[#8B1E24] text-white font-semibold'
                : 'text-[#6C757D] hover:bg-[#F8F9FA] hover:text-[#1E1E24]'
            }`}
          >
            <span>All Categories</span>
            <span className="text-xs tabular-nums opacity-80">{products.length}</span>
          </button>

          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onCategoryChange(cat.slug)}
              className={`w-full text-left px-3 py-2 text-sm transition-colors flex items-center justify-between ${
                selectedCategory.toLowerCase() === cat.slug.toLowerCase()
                  ? 'bg-[#8B1E24] text-white font-semibold'
                  : 'text-[#6C757D] hover:bg-[#F8F9FA] hover:text-[#1E1E24]'
              }`}
            >
              <span>{cat.name}</span>
              <span className="text-xs tabular-nums opacity-80">
                {products.filter((p) => p.category.toLowerCase() === cat.slug.toLowerCase()).length}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div className="pt-5 border-t border-neutral-200">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
            Max Reference Rate
          </h3>
          <span className="text-xs font-mono font-semibold text-[#8B1E24] tabular-nums">
            {formatBDT(maxPrice)}
          </span>
        </div>
        <input
          type="range"
          min={500}
          max={20000}
          step={250}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          aria-label="Maximum price filter"
          className="w-full accent-[#8B1E24]"
        />
        <div className="flex justify-between text-[11px] text-[#6C757D] tabular-nums mt-1">
          <span>৳500</span>
          <span>৳20,000</span>
        </div>
      </div>

      {/* Fabric Type */}
      <div className="pt-5 border-t border-neutral-200">
        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24] mb-3">
          Fabric Type
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {fabricOptions.map((fab) => (
            <button
              key={fab}
              type="button"
              onClick={() => setSelectedFabric(fab)}
              className={`px-3 py-1.5 text-xs border transition-colors ${
                selectedFabric === fab
                  ? 'bg-[#1E1E24] text-white border-[#1E1E24]'
                  : 'bg-white text-[#6C757D] border-neutral-300 hover:border-[#1E1E24]'
              }`}
            >
              {fab === 'all' ? 'All Fabrics' : fab}
            </button>
          ))}
        </div>
      </div>

      {/* Size Filter */}
      <div className="pt-5 border-t border-neutral-200">
        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24] mb-3">
          Size / Tailoring
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {sizeOptions.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setSelectedSize(sz)}
              className={`px-2.5 py-1.5 text-xs border transition-colors ${
                selectedSize === sz
                  ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                  : 'bg-white text-[#6C757D] border-neutral-300 hover:border-[#1E1E24]'
              }`}
            >
              {sz === 'all' ? 'Any' : sz}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={resetFilters}
        className="w-full py-2.5 border border-neutral-300 text-xs font-semibold uppercase tracking-wider text-[#1E1E24] hover:border-[#8B1E24] hover:text-[#8B1E24] transition-colors"
      >
        Reset All Filters
      </button>
    </div>
  );

  return (
    <main className="bg-white min-h-[70vh] py-10 sm:py-12">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Page Heading */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="pb-6 mb-8 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8B1E24] mb-1.5">
              Modern Cloth Store · Product Archive
            </p>
            <h1 className="font-serif text-3xl font-semibold text-[#1E1E24] tracking-tight">
              {newArrivalsOnly
                ? 'New Arrivals'
                : formatCategoryLabel(selectedCategory, categories)}
            </h1>
            {searchQuery && (
              <p className="text-xs text-[#6C757D] mt-1.5 flex items-center gap-2">
                <span>Showing results for &ldquo;{searchQuery}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="text-[#8B1E24] underline"
                >
                  Clear
                </button>
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 text-xs font-semibold uppercase tracking-wider text-[#1E1E24]"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
            </button>

            <span className="text-xs text-[#6C757D] tabular-nums hidden sm:inline">
              {filteredProducts.length} items
            </span>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc' | 'newest')
              }
              aria-label="Sort products"
              className="px-3.5 py-2 border border-neutral-300 text-xs font-medium text-[#1E1E24] bg-white focus:outline-none focus:border-[#8B1E24]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="newest">Sort: Newest</option>
              <option value="price-asc">Rate: Low to High</option>
              <option value="price-desc">Rate: High to Low</option>
            </select>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <aside className="hidden lg:block lg:col-span-3">{renderSidebar()}</aside>

          <div className="lg:col-span-9">
            {filteredProducts.length === 0 ? (
              <div className="bg-[#F8F9FA] border border-neutral-200 p-12 text-center">
                <h2 className="text-lg font-semibold text-[#1E1E24] mb-2">
                  No matching garments or fabrics found
                </h2>
                <p className="text-sm text-[#6C757D] mb-5">
                  Try widening your rate ceiling or clearing active fabric and size filters.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-6 py-2.5 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    categories={categories}
                    showcaseOnlyMode={showcaseOnlyMode}
                    isWishlisted={wishlistIds.includes(product.id)}
                    onToggleWishlist={onToggleWishlist}
                    onQuickView={onQuickView}
                    onOpenProduct={onOpenProduct}
                    onAddToCart={onAddToCart}
                    onInquireProduct={onInquireProduct}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileFiltersOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-80 max-w-full bg-white h-full overflow-y-auto p-6 shadow-xl"
            >
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-neutral-200">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#1E1E24]">
                  Filters
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters"
                >
                  <X className="w-5 h-5 text-[#1E1E24]" />
                </button>
              </div>
              {renderSidebar()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </main>
  );
}
