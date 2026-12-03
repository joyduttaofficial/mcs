import { Eye, Heart, MessageSquare, ShoppingBag } from 'lucide-react';
import { motion } from 'motion/react';
import type { MouseEvent } from 'react';
import type { CategoryItem, Product } from '../types/store';
import { formatBDT, formatCategoryLabel } from '../utils/format';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  categories?: CategoryItem[];
  showcaseOnlyMode?: boolean;
  isWishlisted: boolean;
  onToggleWishlist: (productId: number) => void;
  onQuickView: (product: Product) => void;
  onOpenProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onInquireProduct?: (product: Product) => void;
}

export function ProductCard({
  product,
  categories,
  showcaseOnlyMode = false,
  isWishlisted,
  onToggleWishlist,
  onQuickView,
  onOpenProduct,
  onAddToCart,
  onInquireProduct,
}: ProductCardProps) {
  const effectivePrice = product.discountPrice ?? product.price;
  const hasDiscount = product.discountPrice !== null && product.discountPrice < product.price;
  const outOfStock = product.stock <= 0;
  // Real links so search engines can crawl product pages; plain clicks stay
  // in-app, while Ctrl/Cmd/Shift/middle-click keep normal browser behaviour.
  const productHref = `/product/${encodeURIComponent(product.slug)}`;
  const handleOpen = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpenProduct(product);
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -3 }}
      className="group bg-white border border-neutral-200 flex flex-col transition-shadow duration-200 hover:shadow-md"
    >
      {/* Studio Image Area */}
      <div className="relative aspect-[4/3] bg-[#F3F4F6] overflow-hidden">
        <a
          href={productHref}
          onClick={handleOpen}
          className="w-full h-full block text-left focus:outline-none"
          aria-label={`View ${product.name}`}
          tabIndex={-1}
        >
          <ProductVisual
            imageUrl={product.imageUrl}
            artworkKey={product.artworkKey}
            name={product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </a>

        {/* Wishlist Heart */}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={
            isWishlisted ? `Remove ${product.name} from saved items` : `Save ${product.name}`
          }
          className={`absolute top-3 right-3 w-9 h-9 flex items-center justify-center bg-white/95 border border-neutral-200 transition-colors ${
            isWishlisted ? 'text-[#8B1E24]' : 'text-[#6C757D] hover:text-[#8B1E24]'
          }`}
        >
          <Heart className="w-4 h-4" fill={isWishlisted ? '#8B1E24' : 'none'} />
        </button>

        {(hasDiscount || product.isNewArrival) && (
          <span className="absolute top-3 left-3 bg-[#1E1E24] text-white text-[10px] font-semibold uppercase tracking-[0.12em] px-2.5 py-1">
            {hasDiscount ? 'Featured Rate' : 'New'}
          </span>
        )}
      </div>

      {/* Product Body */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6C757D] flex items-center gap-1.5 mb-1.5">
            <span>{formatCategoryLabel(product.category, categories)}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{product.sku}</span>
          </div>

          <a href={productHref} onClick={handleOpen} className="text-left block w-full">
            <h3 className="text-[16px] font-semibold text-[#1E1E24] group-hover:text-[#8B1E24] transition-colors leading-snug line-clamp-1">
              {product.name}
            </h3>
          </a>

          <p className="text-xs text-[#6C757D] mt-1 line-clamp-1">{product.subtitle}</p>
        </div>

        <div className="pt-2 border-t border-neutral-100 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-[15px] font-bold text-[#1E1E24]">
                {formatBDT(effectivePrice)}
              </span>
              {hasDiscount && (
                <span className="text-xs text-[#6C757D] line-through">
                  {formatBDT(product.price)}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium text-[#6C757D]">
              {showcaseOnlyMode
                ? 'In Showroom'
                : outOfStock
                  ? 'Out of Stock'
                  : `${product.stock} in stock`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {showcaseOnlyMode ? (
              <button
                type="button"
                onClick={() =>
                  onInquireProduct ? onInquireProduct(product) : onOpenProduct(product)
                }
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-[11px] font-bold uppercase tracking-[0.08em] transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Inquire</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => onAddToCart(product)}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-[11px] font-bold uppercase tracking-[0.08em] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>Add to Cart</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onQuickView(product)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white border border-neutral-300 hover:border-[#1E1E24] text-[#1E1E24] text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Quick View</span>
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
