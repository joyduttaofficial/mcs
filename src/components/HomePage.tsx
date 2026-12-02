import { useRef } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  CategoryItem,
  CustomerReview,
  Product,
  ProductCategory,
  SiteSettings,
} from '../types/store';
import type { AppRoute } from './Header';
import { ProductCard } from './ProductCard';
import { ReviewsSection } from './ReviewsSection';

interface HomePageProps {
  settings: SiteSettings;
  categories: CategoryItem[];
  products: Product[];
  reviews: CustomerReview[];
  wishlistIds: number[];
  onToggleWishlist: (productId: number) => void;
  onNavigate: (
    route: AppRoute,
    options?: { category?: ProductCategory | 'all'; subject?: string }
  ) => void;
  onOpenProduct: (product: Product) => void;
  onQuickView: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onReviewSubmitted: (review: CustomerReview) => void;
}

const TRUST_STRIP = [
  {
    stat: '43+ Years of Heritage',
    detail: 'Serving Jashore families since 1983',
    icon: Award,
  },
  {
    stat: '100% Authentic Fabrics',
    detail: 'Direct from master weavers & premier mills',
    icon: ShieldCheck,
  },
  {
    stat: '10,000+ Designs',
    detail: 'Unstitched fabrics, sarees, panjabis & ready-to-wear',
    icon: Layers,
  },
  {
    stat: '#1 Rated in Jashore',
    detail: 'Trusted across three generations',
    icon: Sparkles,
  },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

export function HomePage({
  settings,
  categories,
  products,
  reviews,
  wishlistIds,
  onToggleWishlist,
  onNavigate,
  onOpenProduct,
  onQuickView,
  onAddToCart,
  onReviewSubmitted,
}: HomePageProps) {
  const newArrivals = products.filter((p) => p.isNewArrival);
  const featuredProducts = products.filter((p) => p.isFeatured);
  const displayFeatured =
    newArrivals.length >= 4
      ? [...newArrivals].sort((a, b) => b.id - a.id)
      : featuredProducts.length > 0
        ? featuredProducts
        : products.slice(0, 6);

  const carouselRef = useRef<HTMLDivElement | null>(null);

  const scrollCarousel = (dir: 'prev' | 'next') => {
    if (!carouselRef.current) return;
    const distance = carouselRef.current.clientWidth * 0.75;
    carouselRef.current.scrollBy({
      left: dir === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  const whyIcons = [Award, CheckCircle2, Users];
  const whatsappDigits = (settings.whatsappPhone || '+8801753503305').replace(/\D+/g, '');
  const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(
    settings.hqAddress || 'Haj Mohammed Mohosin Road, Jashore 7400, Bangladesh'
  )}`;

  return (
    <main className="overflow-x-hidden">
      {/* 1. Hero Section */}
      <section className="bg-[#F3F4F6] border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[480px] lg:min-h-[550px]">
          <motion.div
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative bg-[#E5E7EB] overflow-hidden min-h-[320px]"
          >
            {settings.heroImageUrl ? (
              <img
                src={settings.heroImageUrl}
                alt={settings.heroHeadline}
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top lg:h-full"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#2B2D36] to-[#17171C] min-h-[320px]" />
            )}
            <div className="absolute bottom-4 left-4 bg-[#1E1E24]/90 text-white px-4 py-2 text-[11px] font-bold uppercase tracking-[0.18em]">
              Trusted Since 1983 · Jashore
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16 bg-[#F3F4F6]"
          >
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8B1E24] mb-4">
              {settings.brandName} · Est. 1983
            </p>
            <h1
              className="font-serif text-[clamp(2.05rem,3.6vw,3.35rem)] font-semibold text-[#1E1E24] leading-[1.12] tracking-tight mb-5"
              style={{ textWrap: 'balance' }}
            >
              {settings.heroHeadline}
            </h1>
            <p className="text-[15px] sm:text-base text-[#6C757D] leading-relaxed max-w-xl mb-8">
              {settings.heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('new-arrivals')}
                className="px-7 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em] transition-all hover:-translate-y-0.5 shadow-sm whitespace-nowrap"
              >
                {settings.heroCtaText || 'Explore New Arrivals'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('branches')}
                className="px-7 py-3.5 bg-white border border-[#1E1E24] text-[#1E1E24] hover:bg-[#1E1E24] hover:text-white text-xs font-bold uppercase tracking-[0.15em] transition-all hover:-translate-y-0.5 whitespace-nowrap"
              >
                Visit Our Jashore Showroom
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Quick Trust Bar (Social Proof Strip) */}
      <section className="bg-white border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200">
            {TRUST_STRIP.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.stat}
                  variants={fadeUp}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.08 }}
                  className="flex items-start gap-3.5 py-4 lg:py-2 lg:px-5 first:lg:pl-0 last:lg:pr-0"
                >
                  <div className="w-10 h-10 bg-[#F8F9FA] border border-neutral-200 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-[#8B1E24]" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#1E1E24] tracking-tight">
                      {item.stat}
                    </h2>
                    <p className="text-xs text-[#6C757D] mt-1 leading-relaxed">{item.detail}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Shop by Category */}
      <section className="bg-white py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-1.5">
                Shop by Category
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] tracking-tight">
                Curated for Every Occasion &amp; Generation
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shop', { category: 'all' })}
              className="self-start sm:self-auto px-5 py-2.5 border border-[#1E1E24] text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24] hover:bg-[#1E1E24] hover:text-white transition-colors whitespace-nowrap"
            >
              Browse All Categories
            </button>
          </motion.div>

          <div
            className={`grid grid-cols-1 md:grid-cols-2 ${
              categories.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
            } gap-6`}
          >
            {categories.map((cat, idx) => (
              <motion.button
                key={cat.id}
                type="button"
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                onClick={() => onNavigate('shop', { category: cat.slug })}
                className="group relative aspect-[3/4] overflow-hidden bg-[#1E1E24] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E24] hover:-translate-y-1 transition-transform duration-300"
              >
                {cat.imageUrl ? (
                  <img
                    src={cat.imageUrl}
                    alt={cat.name}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#2B2D36] to-[#17171C]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 space-y-2">
                  <h3 className="text-xl font-bold text-white tracking-tight">{cat.name}</h3>
                  <p className="text-xs text-neutral-300 leading-relaxed line-clamp-3">
                    {cat.description || cat.subtitle}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white border-b border-white/60 pb-0.5 group-hover:border-white pt-1">
                    <span>Explore Category</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Featured Section: New Festive & Seasonal Arrivals ("Fresh Off the Loom") */}
      <section className="bg-[#F8F9FA] py-16 border-y border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-1.5">
                New Festive &amp; Seasonal Arrivals
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] tracking-tight">
                Fresh Off the Loom
              </h2>
              <p className="text-sm text-[#6C757D] mt-1.5 max-w-2xl">
                Hand-selected textures, vibrant palettes, and timeless weaves curated for the current
                season in Jashore.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollCarousel('prev')}
                aria-label="Scroll featured products left"
                className="w-10 h-10 bg-white border border-neutral-300 flex items-center justify-center text-[#1E1E24] hover:border-[#8B1E24] hover:text-[#8B1E24] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollCarousel('next')}
                aria-label="Scroll featured products right"
                className="w-10 h-10 bg-white border border-neutral-300 flex items-center justify-center text-[#1E1E24] hover:border-[#8B1E24] hover:text-[#8B1E24] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('shop', { category: 'all' })}
                className="ml-2 px-5 py-2.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.12em] transition-colors whitespace-nowrap"
              >
                View Full Collection
              </button>
            </div>
          </motion.div>

          <div
            ref={carouselRef}
            className="grid grid-flow-col auto-cols-[84%] sm:auto-cols-[48%] lg:auto-cols-[calc((100%-72px)/4)] gap-6 overflow-x-auto pb-2 snap-x snap-mandatory"
          >
            {displayFeatured.map((product, idx) => (
              <motion.div
                key={product.id}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.4, delay: Math.min(idx * 0.06, 0.3) }}
                className="snap-start"
              >
                <ProductCard
                  product={product}
                  categories={categories}
                  showcaseOnlyMode={settings.showcaseOnlyMode}
                  isWishlisted={wishlistIds.includes(product.id)}
                  onToggleWishlist={onToggleWishlist}
                  onQuickView={onQuickView}
                  onOpenProduct={onOpenProduct}
                  onAddToCart={onAddToCart}
                  onInquireProduct={(p) =>
                    onNavigate('contact', {
                      subject: `Product Details Inquiry: ${p.name} (${p.sku})`,
                    })
                  }
                />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Our Legacy Banner (Mini About Us Teaser) */}
      <section className="bg-white py-16 border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55 }}
            className="grid grid-cols-1 lg:grid-cols-12 items-stretch border border-neutral-200 bg-[#F8F9FA]"
          >
            <div className="lg:col-span-6 relative min-h-[280px] bg-neutral-200 overflow-hidden">
              {settings.saleImageUrl ? (
                <img
                  src={settings.saleImageUrl}
                  alt={settings.saleHeadline}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover lg:h-full transition-transform duration-700 hover:scale-105"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#2B2D36] to-[#17171C] min-h-[280px]" />
              )}
            </div>

            <div className="lg:col-span-6 flex flex-col justify-center p-8 sm:p-12 lg:p-14">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-3">
                Our Legacy · Since 1983
              </p>
              <h2
                className="font-serif text-2xl sm:text-3xl font-semibold text-[#1E1E24] leading-snug mb-4"
                style={{ textWrap: 'balance' }}
              >
                {settings.saleHeadline}
              </h2>
              <p className="text-[15px] text-[#6C757D] leading-relaxed mb-7">
                {settings.saleDescription}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.16em] transition-colors whitespace-nowrap"
                >
                  <span>Read Our Full Story</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 6. Why Shop With Us */}
      <section className="bg-white py-16 border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="text-center max-w-2xl mx-auto mb-12"
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-2">
              Why Shop With Us
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#1E1E24]">
              Honest Quality Across Generations
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {settings.serviceHighlights.map((item, idx) => {
              const Icon = whyIcons[idx % whyIcons.length];
              return (
                <motion.div
                  key={item.title}
                  variants={fadeUp}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.08 }}
                  className="bg-[#F8F9FA] border border-neutral-200 p-7 hover:border-[#8B1E24]/50 transition-colors"
                >
                  <div className="w-11 h-11 bg-white border border-neutral-200 text-[#8B1E24] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#1E1E24] mb-2">{item.title}</h3>
                  <p className="text-sm text-[#6C757D] leading-relaxed">{item.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Customer Voices from Jashore & Review Submission */}
      <ReviewsSection
        reviews={reviews}
        products={products}
        onReviewSubmitted={onReviewSubmitted}
      />

      {/* 8. Store Location & Hours Banner */}
      <section className="bg-[#1E1E24] text-white py-16 border-t border-neutral-800">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55 }}
          className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
        >
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#E0B97E]">
              Jashore Flagship Showroom
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white">
              Experience the Fabric in Person
            </h2>
            <div className="space-y-2.5 text-sm text-neutral-300 pt-2">
              <p className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#E0B97E] shrink-0 mt-1" />
                <span>{settings.hqAddress}</span>
              </p>
              <p className="flex items-center gap-3">
                <Clock className="w-4 h-4 text-[#E0B97E] shrink-0" />
                <span>{settings.showroomHours || 'Saturday – Thursday: 10:00 AM – 10:00 PM'}</span>
              </p>
              <p className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className="inline-flex items-center gap-2 tabular-nums">
                  <Phone className="w-4 h-4 text-[#E0B97E] shrink-0" />
                  {settings.supportPhone}
                </span>
                <span className="inline-flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#E0B97E] shrink-0" />
                  {settings.contactEmail}
                </span>
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-white text-[#1E1E24] hover:bg-neutral-100 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
            >
              <span>Get Directions on Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={`https://wa.me/${whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Message Us on WhatsApp</span>
            </a>
          </div>
        </motion.div>
      </section>
    </main>
  );
}
