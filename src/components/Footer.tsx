import { useState, type FormEvent, type MouseEvent } from 'react';
import {
  ArrowRight,
  Clock,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ProductCategory, SiteSettings } from '../types/store';
import { isJsonResponse } from '../services/cloudStorefront';
import type { AppRoute } from './Header';

// Official profiles; keep in sync with "sameAs" in index.html.
const SOCIAL_LINKS = [
  { label: 'Facebook', href: 'https://www.facebook.com/ModernClothStoreOfficial', Icon: Facebook },
  { label: 'Instagram', href: 'https://www.instagram.com/modernclothstoreofficial', Icon: Instagram },
];

interface FooterProps {
  settings: SiteSettings;
  onNavigate: (
    route: AppRoute,
    options?: { category?: ProductCategory | 'all'; subject?: string }
  ) => void;
  onOpenExchangePolicy: () => void;
  onOpenTrackOrder: () => void;
}

export function Footer({
  settings,
  onNavigate,
  onOpenExchangePolicy,
  onOpenTrackOrder,
}: FooterProps) {
  // Real links (crawlable by search engines and agents); plain clicks stay in-app.
  const linkClick = (e: MouseEvent<HTMLAnchorElement>, route: AppRoute) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(route);
  };
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      if (isJsonResponse(res)) {
        const data = await res.json();
        setFeedback({
          type: 'ok',
          text: data.alreadyExists
            ? 'You are already subscribed to our seasonal updates.'
            : 'Thank you for subscribing to Modern Cloth Store.',
        });
        setEmail('');
        return;
      }
      if (res.status === 400) {
        const errData = await res.json().catch(() => ({}));
        setFeedback({ type: 'err', text: errData.error || 'Please enter a valid email address.' });
        return;
      }
    } catch {
      // Fall through to local/static confirmation
    } finally {
      setSubmitting(false);
    }

    setFeedback({
      type: 'ok',
      text: 'Thank you for subscribing to Modern Cloth Store seasonal updates.',
    });
    setEmail('');
  };

  const whatsappDigits = (settings.whatsappPhone || settings.supportPhone).replace(/\D+/g, '');

  return (
    <footer className="bg-[#1E1E24] text-white border-t border-neutral-800 overflow-hidden">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Brand Summary & Featured Collection (4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#E5A9AE] mb-2">
                Est. 1983 · Jashore
              </p>
              <h2 className="font-serif text-xl font-semibold text-white tracking-tight">
                {settings.brandName}
              </h2>
              <p className="text-sm text-neutral-300 mt-2.5 leading-relaxed">
                {settings.tagline}
              </p>
              <div className="flex items-center gap-2.5 mt-4">
                {SOCIAL_LINKS.map(({ label, href, Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer me"
                    aria-label={`${settings.brandName} on ${label}`}
                    title={label}
                    className="w-9 h-9 flex items-center justify-center border border-neutral-700 text-neutral-300 hover:text-white hover:border-[#8B1E24] hover:bg-[#8B1E24] transition-colors"
                  >
                    <Icon className="w-4 h-4" />
                  </a>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('shop', { category: 'all' })}
              className="group block text-left w-full bg-[#27272E] border border-neutral-700/70 overflow-hidden hover:border-[#8B1E24] transition-colors"
            >
              <div className="aspect-[16/9] overflow-hidden bg-neutral-800">
                {settings.footerPromoImageUrl ? (
                  <img
                    src={settings.footerPromoImageUrl}
                    alt={settings.footerPromoTitle}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#2B2D36] to-[#17171C] flex items-center justify-center">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400">
                      {settings.brandName}
                    </span>
                  </div>
                )}
              </div>
              <div className="p-3.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white group-hover:text-neutral-200 leading-snug">
                  {settings.footerPromoTitle}
                </span>
                <ArrowRight className="w-4 h-4 text-[#E5A9AE] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          </div>

          {/* Quick Links (2 cols) */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-white mb-5">
              Quick Links
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="hover:text-white transition-colors text-left"
                >
                  Home
                </button>
              </li>
              <li>
                <a
                  href="/about"
                  onClick={(e) => linkClick(e, 'about')}
                  className="hover:text-white transition-colors"
                >
                  About Us
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('shop', { category: 'all' })}
                  className="hover:text-white transition-colors text-left"
                >
                  Collections
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('new-arrivals')}
                  className="hover:text-white transition-colors text-left"
                >
                  New Arrivals
                </button>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => linkClick(e, 'contact')}
                  className="hover:text-white transition-colors"
                >
                  Contact &amp; Location
                </a>
              </li>
            </ul>
          </div>

          {/* Customer Care (2 cols) */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-white mb-5">
              Customer Care
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('catalogue')}
                  className="hover:text-white transition-colors text-left"
                >
                  Fabric Care Guide
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate('contact', { subject: 'Bridal & Bulk Orders' })
                  }
                  className="hover:text-white transition-colors text-left"
                >
                  Bulk &amp; Wedding Orders
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenExchangePolicy}
                  className="hover:text-white transition-colors text-left"
                >
                  Return &amp; Exchange Policy
                </button>
              </li>
              <li>
                <a
                  href="/privacy"
                  onClick={(e) => linkClick(e, 'privacy')}
                  className="hover:text-white transition-colors"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) => linkClick(e, 'terms')}
                  className="hover:text-white transition-colors"
                >
                  Terms of Use
                </a>
              </li>
              {!settings.showcaseOnlyMode && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenTrackOrder}
                    className="hover:text-white transition-colors text-left"
                  >
                    Track Order
                  </button>
                </li>
              )}
              <li className="pt-2 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="text-xs text-neutral-400 hover:text-white transition-colors text-left"
                >
                  Super Admin Login
                </button>
              </li>
            </ul>
          </div>

          {/* Contact Info & Newsletter (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-white mb-5">
                Showroom &amp; Contact
              </h3>
              <ul className="space-y-3 text-sm text-neutral-300">
                <li className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#E5A9AE] shrink-0 mt-1" />
                  <span>{settings.hqAddress}</span>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#E5A9AE] shrink-0" />
                  <a
                    href={`tel:${settings.supportPhone.replace(/\s+/g, '')}`}
                    className="hover:text-white transition-colors tabular-nums"
                  >
                    Customer Care: {settings.supportPhone}
                  </a>
                </li>
                <li className="flex items-center gap-3">
                  <MessageCircle className="w-4 h-4 text-[#E5A9AE] shrink-0" />
                  <a
                    href={`https://wa.me/${whatsappDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white transition-colors tabular-nums"
                  >
                    WhatsApp: {settings.whatsappPhone || settings.supportPhone}
                  </a>
                </li>
                <li className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#E5A9AE] shrink-0" />
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    className="hover:text-white transition-colors break-all"
                  >
                    {settings.contactEmail}
                  </a>
                </li>
                <li className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#E5A9AE] shrink-0 mt-0.5" />
                  <span className="text-xs text-neutral-400">{settings.showroomHours}</span>
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-neutral-800">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-300 mb-2.5">
                Seasonal Updates
              </p>
              <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  aria-label="Newsletter email address"
                  className="flex-1 px-3.5 py-2.5 text-sm bg-[#27272E] border border-neutral-700 text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#8B1E24]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="py-2.5 px-5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors disabled:opacity-60 shrink-0"
                >
                  {submitting ? '...' : 'SUBSCRIBE'}
                </button>
              </form>
              {feedback && (
                <p
                  className={`text-xs pt-2 ${
                    feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {feedback.text}
                </p>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Bottom Copyright Bar */}
      <div className="border-t border-neutral-800 bg-[#17171C]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-400">
          <span>{settings.copyrightText}</span>
          <span>Chairman Mr. Bishanatha Dutta · Director &amp; GM Joy Dutta</span>
        </div>
      </div>
    </footer>
  );
}
