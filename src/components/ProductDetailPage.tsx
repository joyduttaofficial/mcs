import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Heart,
  MapPin,
  MessageSquare,
  Minus,
  Plus,
  Ruler,
  ShoppingBag,
} from 'lucide-react';
import type { CategoryItem, CustomerReview, Product } from '../types/store';
import { formatBDT, formatCategoryLabel } from '../utils/format';
import { ProductCard } from './ProductCard';
import { ProductVisual } from './ProductVisual';
import { ReviewsSection } from './ReviewsSection';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  categories: CategoryItem[];
  relatedProducts: Product[];
  reviews: CustomerReview[];
  showcaseOnlyMode?: boolean;
  wishlistIds: number[];
  onToggleWishlist: (productId: number) => void;
  onBackToShop: () => void;
  onOpenProduct: (product: Product) => void;
  onQuickView: (product: Product) => void;
  onAddToCart: (product: Product, size?: string, quantity?: number, tailoringNote?: string) => void;
  onInquireProduct: (product: Product, selectedSize?: string, tailoringNote?: string) => void;
  onReviewSubmitted: (review: CustomerReview) => void;
}

export function ProductDetailPage({
  product,
  allProducts,
  categories,
  relatedProducts,
  reviews,
  showcaseOnlyMode = false,
  wishlistIds,
  onToggleWishlist,
  onBackToShop,
  onOpenProduct,
  onQuickView,
  onAddToCart,
  onInquireProduct,
  onReviewSubmitted,
}: ProductDetailPageProps) {
  const defaultSizes =
    product.sizes && product.sizes.length > 0
      ? product.sizes
      : ['S', 'M', 'L', 'XL', 'XXL'];
  const [selectedSize, setSelectedSize] = useState<string>(defaultSizes[0]);
  const [quantity, setQuantity] = useState<number>(1);
  const [tailoringNote, setTailoringNote] = useState<string>('');
  const [addedNotice, setAddedNotice] = useState(false);

  const effectivePrice = product.discountPrice ?? product.price;
  const hasDiscount = product.discountPrice !== null && product.discountPrice < product.price;
  const isCustomTailoring = selectedSize.toLowerCase().includes('tailoring');
  const isWishlisted = wishlistIds.includes(product.id);

  const handleAdd = () => {
    onAddToCart(
      product,
      selectedSize,
      quantity,
      isCustomTailoring ? tailoringNote : ''
    );
    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 1800);
  };

  return (
    <main className="bg-white">
      <div className="py-10 sm:py-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBackToShop}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6C757D] hover:text-[#8B1E24] mb-8 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to All Products
          </button>

          {/* Contiguous Product Details Module */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Sticky Studio Gallery */}
            <div className="lg:col-span-6 lg:sticky lg:top-28">
              <div className="aspect-[4/3] bg-[#F3F4F6] border border-neutral-200 overflow-hidden">
                <ProductVisual
                  imageUrl={product.imageUrl}
                  artworkKey={product.artworkKey}
                  name={product.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 text-xs text-[#6C757D]">
                <div className="bg-[#F8F9FA] border border-neutral-200 p-3">
                  <span className="block font-semibold text-[#1E1E24]">Composition</span>
                  <span className="mt-0.5 block">{product.fabricType}</span>
                </div>
                <div className="bg-[#F8F9FA] border border-neutral-200 p-3">
                  <span className="block font-semibold text-[#1E1E24]">Reference SKU</span>
                  <span className="mt-0.5 block font-mono">{product.sku}</span>
                </div>
                <div className="bg-[#F8F9FA] border border-neutral-200 p-3">
                  <span className="block font-semibold text-[#1E1E24]">Availability</span>
                  <span className="mt-0.5 block">Showrooms &amp; Tailoring</span>
                </div>
              </div>
            </div>

            {/* Right Sticky Details & Inquiry Module */}
            <div className="lg:col-span-6 space-y-6">
              <div className="border-b border-neutral-200 pb-5">
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8B1E24] flex items-center gap-2 mb-2">
                  <span>{formatCategoryLabel(product.category, categories)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {showcaseOnlyMode
                      ? 'Available in Showroom'
                      : product.stock > 0
                        ? `${product.stock} In Stock`
                        : 'Out of Stock'}
                  </span>
                </div>
                <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] tracking-tight">
                  {product.name}
                </h1>
                <p className="text-sm text-[#6C757D] mt-2">{product.subtitle}</p>

                <div className="mt-5 flex items-baseline gap-3 tabular-nums">
                  <span className="text-2xl font-bold text-[#1E1E24]">
                    {formatBDT(effectivePrice)}
                  </span>
                  {hasDiscount && (
                    <span className="text-base text-[#6C757D] line-through">
                      {formatBDT(product.price)}
                    </span>
                  )}
                  <span className="text-xs text-[#6C757D]">(Showroom Reference Price)</span>
                </div>
              </div>

              <p className="text-[15px] text-[#6C757D] leading-relaxed">{product.description}</p>

              {/* Size / Format Selector */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1E1E24]">
                    Available Sizes / Format
                  </span>
                  <span className="text-xs text-[#6C757D] inline-flex items-center gap-1">
                    <Ruler className="w-3.5 h-3.5" />
                    Bespoke Fit Available
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {defaultSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-4 py-2.5 text-xs font-semibold border transition-colors ${
                        selectedSize === sz
                          ? 'bg-[#1E1E24] text-white border-[#1E1E24]'
                          : 'bg-white text-[#1E1E24] border-neutral-300 hover:border-[#8B1E24]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Tailoring Measurement Note */}
              {isCustomTailoring && (
                <div className="bg-[#F8F9FA] border border-neutral-200 p-4 space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#1E1E24]">
                    Tailoring Preferences / Measurement Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={tailoringNote}
                    onChange={(e) => setTailoringNote(e.target.value)}
                    placeholder='e.g. Chest 40", Waist 33", Sleeve 24.5", Slim Fit or book in-store measurement at Jashore Flagship'
                    className="w-full p-2.5 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#8B1E24]"
                  />
                </div>
              )}

              {showcaseOnlyMode ? (
                <div className="space-y-3 pt-2">
                  <div className="bg-[#F8F9FA] border border-neutral-200 p-4 text-xs text-[#6C757D] flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-[#8B1E24] shrink-0 mt-0.5" />
                    <span>
                      Online purchasing is disabled on this showcase. Inspect full fabric details here
                      and send an inquiry or visit our Jashore, Dhaka, Khulna, or Chattogram
                      showrooms.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onInquireProduct(
                          product,
                          selectedSize,
                          isCustomTailoring ? tailoringNote : ''
                        )
                      }
                      className="flex-1 min-w-[220px] h-12 px-6 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em] inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Inquire About This Product</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product.id)}
                      aria-label="Save to list"
                      className={`h-12 px-5 border inline-flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                        isWishlisted
                          ? 'border-[#8B1E24] text-[#8B1E24] bg-[#8B1E24]/5'
                          : 'border-neutral-300 text-[#1E1E24] hover:border-[#8B1E24]'
                      }`}
                    >
                      <Heart className="w-4 h-4" fill={isWishlisted ? '#8B1E24' : 'none'} />
                      <span>{isWishlisted ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center border border-neutral-300 bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="w-11 h-12 flex items-center justify-center text-[#1E1E24] hover:bg-[#F8F9FA]"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-11 text-center text-sm font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))
                      }
                      aria-label="Increase quantity"
                      className="w-11 h-12 flex items-center justify-center text-[#1E1E24] hover:bg-[#F8F9FA]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={handleAdd}
                    className="flex-1 min-w-[200px] h-12 px-6 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45"
                  >
                    {addedNotice ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Added to Cart</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" />
                        <span>{product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    aria-label="Toggle wishlist"
                    className={`w-12 h-12 border flex items-center justify-center transition-colors ${
                      isWishlisted
                        ? 'border-[#8B1E24] text-[#8B1E24] bg-[#8B1E24]/5'
                        : 'border-neutral-300 text-[#1E1E24] hover:border-[#8B1E24]'
                    }`}
                  >
                    <Heart className="w-4 h-4" fill={isWishlisted ? '#8B1E24' : 'none'} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Related Products */}
          {relatedProducts.length > 0 && (
            <section className="mt-16 pt-12 border-t border-neutral-200">
              <h2 className="font-serif text-2xl font-semibold text-[#1E1E24] mb-7">
                Related Products
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {relatedProducts.map((item) => (
                  <ProductCard
                    key={item.id}
                    product={item}
                    categories={categories}
                    showcaseOnlyMode={showcaseOnlyMode}
                    isWishlisted={wishlistIds.includes(item.id)}
                    onToggleWishlist={onToggleWishlist}
                    onQuickView={onQuickView}
                    onOpenProduct={onOpenProduct}
                    onAddToCart={(p) => onAddToCart(p)}
                    onInquireProduct={(p) => onInquireProduct(p)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Product Reviews & Submission */}
      <ReviewsSection
        reviews={reviews}
        products={allProducts}
        fixedProductId={product.id}
        heading={`Reviews for ${product.name}`}
        subtitle="Share your thoughts on this cloth or garment to help fellow patrons."
        onReviewSubmitted={onReviewSubmitted}
      />
    </main>
  );
}
