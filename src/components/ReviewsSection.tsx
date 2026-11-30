import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, MessageSquarePlus, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { isJsonResponse, submitCloudReview } from '../services/cloudStorefront';
import type { CustomerReview, Product } from '../types/store';
import { formatShortDate } from '../utils/format';

interface ReviewsSectionProps {
  reviews: CustomerReview[];
  products: Product[];
  fixedProductId?: number | null;
  heading?: string;
  subtitle?: string;
  onReviewSubmitted: (review: CustomerReview) => void;
}

export function ReviewsSection({
  reviews,
  products,
  fixedProductId = null,
  heading = 'Customer Reviews & Feedback',
  subtitle = 'Read genuine impressions from our valued patrons across Bangladesh or share your own experience with Modern Cloth Store.',
  onReviewSubmitted,
}: ReviewsSectionProps) {
  const { user, profile, signInWithGoogle } = useAuth();
  const [formOpen, setFormOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerCity, setCustomerCity] = useState('Jashore');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    fixedProductId ? String(fixedProductId) : ''
  );
  const [rating, setRating] = useState<number>(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  useEffect(() => {
    if (user && !customerName) {
      setCustomerName(profile?.displayName || user.displayName || '');
    }
  }, [user, profile, customerName]);

  const visibleReviews = fixedProductId
    ? reviews.filter((r) => r.productId === fixedProductId || r.productId === null)
    : reviews;

  const avgRating =
    visibleReviews.length > 0
      ? (
          visibleReviews.reduce((sum, r) => sum + r.rating, 0) / visibleReviews.length
        ).toFixed(1)
      : '5.0';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const pid = fixedProductId ?? (selectedProductId ? Number(selectedProductId) : null);
    const matchedProd = pid ? products.find((p) => p.id === pid) : null;
    const resolvedProductName = matchedProd?.name || 'General Showroom Experience';

    try {
      let handledViaExpress = false;
      try {
        const res = await fetch('/api/reviews', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName,
            customerCity,
            productId: pid,
            rating,
            title,
            comment,
          }),
        });
        if (isJsonResponse(res)) {
          const data = await res.json();
          handledViaExpress = true;
          if (user && user.emailVerified) {
            await submitCloudReview({
              authorId: user.uid,
              customerName,
              customerCity,
              productId: pid,
              productName: data.productName || resolvedProductName,
              rating,
              title,
              comment,
            }).catch(() => {});
          }
          onReviewSubmitted(data);
        } else if (res.status === 400) {
          const errData = await res.json().catch(() => ({}));
          setError(errData.error || 'Could not submit review.');
          return;
        }
      } catch {
        // Static/Vercel deploy: Express route unavailable -> fall through to Firestore
      }

      if (!handledViaExpress) {
        if (!user || !user.emailVerified) {
          setError('Please sign in with Google below so your review is verified and saved live.');
          return;
        }
        const saved = await submitCloudReview({
          authorId: user.uid,
          customerName,
          customerCity,
          productId: pid,
          productName: resolvedProductName,
          rating,
          title,
          comment,
        });
        onReviewSubmitted(saved);
      }

      setCustomerName('');
      setTitle('');
      setComment('');
      setRating(5);
      setSubmittedNotice(true);
      setFormOpen(false);
      setTimeout(() => setSubmittedNotice(false), 4000);
    } catch {
      setError('Could not save review right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-[#F8F9FA] py-16 border-t border-neutral-200">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8B1E24] mb-2">
              Patron Impressions · {avgRating} / 5.0 ({visibleReviews.length} Reviews)
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#1E1E24] tracking-tight">
              {heading}
            </h2>
            <p className="text-sm text-[#6C757D] mt-2 leading-relaxed">{subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors shrink-0"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>{formOpen ? 'Close Review Form' : 'Write a Customer Review'}</span>
          </button>
        </div>

        {submittedNotice && (
          <div className="mb-8 p-4 bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-sm text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>Thank you for sharing your review with Modern Cloth Store. It is now live below.</span>
          </div>
        )}

        {/* Inline Review Submission Form */}
        <AnimatePresence>
          {formOpen && (
            <motion.form
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              onSubmit={handleSubmit}
              className="mb-10 bg-white border border-neutral-200 p-6 sm:p-8 space-y-5"
            >
            <div className="border-b border-neutral-200 pb-3">
              <h3 className="text-base font-bold text-[#1E1E24]">Submit Your Review</h3>
              <p className="text-xs text-[#6C757D] mt-0.5">
                Your honest feedback helps us improve our cloths, tailoring precision, and service.
              </p>
            </div>

            {error && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-3">
                <span>{error}</span>
                {!user && (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="px-3.5 py-1.5 bg-[#8B1E24] text-white text-[11px] font-bold uppercase tracking-wider shrink-0"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                  City / District
                </label>
                <input
                  type="text"
                  required
                  value={customerCity}
                  onChange={(e) => setCustomerCity(e.target.value)}
                  placeholder="e.g. Jashore, Dhaka"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                />
              </div>

              {!fixedProductId && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                    Fabric / Item (Optional)
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-[#8B1E24]"
                  >
                    <option value="">General Store &amp; Tailoring Experience</option>
                    {products.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-4">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                  Rating
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="p-1 focus:outline-none"
                    >
                      <Star
                        className="w-6 h-6 transition-colors"
                        fill={star <= rating ? '#8B1E24' : 'none'}
                        stroke={star <= rating ? '#8B1E24' : '#9CA3AF'}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-semibold text-[#1E1E24] tabular-nums">
                    {rating} / 5
                  </span>
                </div>
              </div>

              <div className="sm:col-span-8">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                  Review Headline
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Exceptional fabric drape & tailored finish"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                Your Review
              </label>
              <textarea
                rows={3}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share details on fabric comfort, stitching quality, fitting experience, or showroom hospitality..."
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="px-7 py-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Review'}
              </button>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-5 py-3 border border-neutral-300 text-xs font-semibold uppercase tracking-wider text-[#1E1E24]"
              >
                Cancel
              </button>
            </div>
          </motion.form>
        )}
        </AnimatePresence>

        {/* Reviews Grid */}
        {visibleReviews.length === 0 ? (
          <div className="bg-white border border-neutral-200 p-10 text-center">
            <p className="text-sm text-[#6C757D]">
              No reviews yet. Be the first patron to share feedback.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleReviews.slice(0, 6).map((rev, idx) => (
              <motion.article
                key={rev.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: 0.4, delay: (idx % 3) * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white border border-neutral-200 p-6 flex flex-col justify-between gap-4 hover:shadow-sm transition-shadow"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className="w-4 h-4"
                          fill={s <= rev.rating ? '#8B1E24' : 'none'}
                          stroke={s <= rev.rating ? '#8B1E24' : '#D1D5DB'}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-[#6C757D]">
                      {formatShortDate(rev.createdAt)}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-[#1E1E24] leading-snug mb-2">
                    {rev.title}
                  </h3>
                  <p className="text-sm text-[#6C757D] leading-relaxed">{rev.comment}</p>
                </div>

                <div className="pt-3 border-t border-neutral-100 text-xs">
                  <span className="font-semibold text-[#1E1E24]">{rev.customerName}</span>
                  <span className="text-[#6C757D]"> · {rev.customerCity}</span>
                  {rev.productName && (
                    <span className="block text-[11px] text-[#8B1E24] mt-0.5 font-medium">
                      {rev.productName}
                    </span>
                  )}
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
