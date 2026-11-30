import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { isJsonResponse } from '../services/cloudStorefront';
import type { CartItem, Order, PaymentMethod } from '../types/store';
import { formatBDT } from '../utils/format';
import { ProductVisual } from './ProductVisual';

interface CartCheckoutDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (index: number, delta: number) => void;
  onRemoveItem: (index: number) => void;
  onClearCart: () => void;
  onOrderCreated: (order: Order) => void;
}

export function CartCheckoutDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountPercent: number;
  } | null>(null);
  const [promoError, setPromoError] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('Jashore');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + (item.product.discountPrice ?? item.product.price) * item.quantity,
    0
  );
  const discountAmount = appliedPromo
    ? Math.round((subtotal * appliedPromo.discountPercent) / 100)
    : 0;
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const shippingFee = items.length === 0 ? 0 : afterDiscount >= 5000 ? 0 : 120;
  const totalAmount = afterDiscount + shippingFee;

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoError('');
    try {
      const res = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoInput, subtotal }),
      });
      if (!isJsonResponse(res)) {
        const clean = promoInput.trim().toUpperCase();
        if (clean === 'MODERN15') {
          setAppliedPromo({ code: 'MODERN15', discountPercent: 15 });
        } else {
          setPromoError('Could not verify promo code online.');
          setAppliedPromo(null);
        }
        return;
      }
      const data = await res.json();
      setAppliedPromo({ code: data.code, discountPercent: data.discountPercent });
    } catch {
      setPromoError('Could not verify promo code.');
    }
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setCheckoutError('');
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          shippingAddress,
          city,
          paymentMethod,
          paymentReference,
          promoCode: appliedPromo?.code || '',
          notes,
          items: items.map((item) => ({
            productId: item.product.id,
            size: item.size,
            quantity: item.quantity,
            tailoringNote: item.tailoringNote || '',
          })),
        }),
      });
      if (!isJsonResponse(res)) {
        setCheckoutError(
          'Online checkout server is unavailable here. Please use Contact Us or WhatsApp to confirm this fabric selection.'
        );
        return;
      }
      const data = await res.json();
      setConfirmedOrder(data);
      setStep('confirmed');
      onClearCart();
      onOrderCreated(data);
    } catch {
      setCheckoutError('Unable to reach order desk right now. Please contact us via WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (step === 'confirmed') {
      setStep('cart');
      setConfirmedOrder(null);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/55" onClick={handleClose} />

      <aside className="relative z-10 w-full max-w-lg bg-white h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#8B1E24]" />
            <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
              {step === 'cart'
                ? `Shopping Bag (${items.reduce((s, i) => s + i.quantity, 0)})`
                : step === 'checkout'
                  ? 'Checkout & Delivery'
                  : 'Order Confirmed'}
            </h2>
          </div>
          <button type="button" onClick={handleClose} aria-label="Close shopping bag">
            <X className="w-5 h-5 text-[#1E1E24]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="py-8 space-y-6">
              <div className="text-center space-y-2">
                <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8B1E24]">
                  Thank You, {confirmedOrder.customerName}
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#1E1E24]">
                  Order #{confirmedOrder.orderNumber} Confirmed
                </h3>
                <p className="text-sm text-[#6C757D]">
                  Status: <span className="font-semibold text-[#1E1E24]">{confirmedOrder.status}</span> ·{' '}
                  {confirmedOrder.paymentMethod}
                </p>
              </div>

              <div className="bg-[#F8F9FA] border border-neutral-200 p-5 space-y-3 text-sm">
                <div className="flex justify-between text-xs text-[#6C757D]">
                  <span>Delivery Address</span>
                  <span className="text-[#1E1E24] font-medium text-right">
                    {confirmedOrder.shippingAddress}, {confirmedOrder.city}
                  </span>
                </div>
                <div className="border-t border-neutral-200 pt-3 space-y-2">
                  {confirmedOrder.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs">
                      <span>
                        {item.name} ({item.size}) × {item.quantity}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatBDT(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-neutral-200 pt-3 flex justify-between font-bold text-[#1E1E24] tabular-nums">
                  <span>Total Paid / Payable</span>
                  <span>{formatBDT(confirmedOrder.totalAmount)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="w-full py-3.5 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-[0.14em]"
              >
                Continue Shopping
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <ShoppingBag className="w-10 h-10 text-neutral-300 mx-auto" />
              <p className="text-sm text-[#6C757D]">Your shopping bag is currently empty.</p>
              <button
                type="button"
                onClick={handleClose}
                className="px-6 py-2.5 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider"
              >
                Browse Collections
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-5">
              {/* Free shipping progress note */}
              <div className="bg-[#F8F9FA] border border-neutral-200 px-4 py-3 text-xs text-[#6C757D]">
                {afterDiscount >= 5000 ? (
                  <span className="text-emerald-800 font-medium">
                    Complimentary nationwide delivery unlocked for this order.
                  </span>
                ) : (
                  <span>
                    Add <strong className="text-[#1E1E24] tabular-nums">{formatBDT(5000 - afterDiscount)}</strong> more for free nationwide delivery (standard fee ৳120).
                  </span>
                )}
              </div>

              {items.map((item, idx) => {
                const unitPrice = item.product.discountPrice ?? item.product.price;
                return (
                  <div
                    key={`${item.product.id}-${item.size}`}
                    className="flex gap-4 pb-5 border-b border-neutral-200"
                  >
                    <div className="w-20 h-20 bg-[#F3F4F6] shrink-0 overflow-hidden">
                      <ProductVisual
                        imageUrl={item.product.imageUrl}
                        artworkKey={item.product.artworkKey}
                        name={item.product.name}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#1E1E24] leading-snug">
                          {item.product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(idx)}
                          aria-label={`Remove ${item.product.name}`}
                          className="text-[#6C757D] hover:text-[#8B1E24]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#6C757D] mt-0.5">Size: {item.size}</p>
                      {item.tailoringNote && (
                        <p className="text-[11px] text-[#8B1E24] mt-1">
                          Note: {item.tailoringNote}
                        </p>
                      )}

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center border border-neutral-300">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(idx, -1)}
                            aria-label="Decrease quantity"
                            className="w-7 h-7 flex items-center justify-center hover:bg-[#F8F9FA]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-8 text-center text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(idx, 1)}
                            aria-label="Increase quantity"
                            className="w-7 h-7 flex items-center justify-center hover:bg-[#F8F9FA]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-sm font-bold text-[#1E1E24] tabular-nums">
                          {formatBDT(unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Promo Code */}
              <div className="pt-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-2">
                  Promo Code
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-[#6C757D] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Try MODERN15"
                      className="w-full pl-9 pr-3 py-2 border border-neutral-300 text-xs uppercase focus:outline-none focus:border-[#8B1E24]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="px-4 py-2 bg-[#1E1E24] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#8B1E24] transition-colors"
                  >
                    Apply
                  </button>
                </div>
                {promoError && <p className="text-xs text-[#8B1E24] mt-1.5">{promoError}</p>}
                {appliedPromo && (
                  <p className="text-xs text-emerald-700 mt-1.5">
                    Code {appliedPromo.code} applied ({appliedPromo.discountPercent}% off)
                  </p>
                )}
              </div>
            </div>
          ) : (
            <form id="mcs-checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
              {checkoutError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {checkoutError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Recipient full name"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+880 17XX-XXXXXX"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                    City / District
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-[#8B1E24]"
                  >
                    <option value="Jashore">Jashore</option>
                    <option value="Dhaka">Dhaka</option>
                    <option value="Khulna">Khulna</option>
                    <option value="Chattogram">Chattogram</option>
                    <option value="Sylhet">Sylhet</option>
                    <option value="Rajshahi">Rajshahi</option>
                    <option value="Other Bangladesh">Other District (BD)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="Receipt email address"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                  Street / Delivery Address
                </label>
                <textarea
                  rows={2}
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="House, Road, Area, Postal Code"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                />
              </div>

              {/* Payment Method */}
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-2">
                  Payment Method
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['COD', 'bKash', 'Nagad'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2.5 text-xs font-bold border transition-colors ${
                        paymentMethod === method
                          ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                          : 'bg-white text-[#1E1E24] border-neutral-300'
                      }`}
                    >
                      {method === 'COD' ? 'Cash on Delivery' : method}
                    </button>
                  ))}
                </div>
              </div>

              {(paymentMethod === 'bKash' || paymentMethod === 'Nagad') && (
                <div className="bg-[#F8F9FA] border border-neutral-200 p-3.5 space-y-2">
                  <p className="text-xs text-[#6C757D]">
                    Send <strong className="text-[#1E1E24] tabular-nums">{formatBDT(totalAmount)}</strong> via{' '}
                    <strong>{paymentMethod}</strong> Merchant/Personal to{' '}
                    <span className="font-mono text-[#1E1E24]">+880 1700-000000</span> and enter your
                    Transaction ID below.
                  </p>
                  <input
                    type="text"
                    required
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder={`${paymentMethod} TrxID / Sender Number`}
                    className="w-full px-3 py-2 bg-white border border-neutral-300 text-xs focus:outline-none focus:border-[#8B1E24]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1">
                  Delivery / Tailoring Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preferred delivery window or fitting instructions"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                />
              </div>
            </form>
          )}
        </div>

        {/* Footer Totals & Action */}
        {items.length > 0 && step !== 'confirmed' && (
          <div className="p-6 border-t border-neutral-200 bg-[#F8F9FA] space-y-3">
            <div className="space-y-1.5 text-xs text-[#6C757D] tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="text-[#1E1E24] font-medium">{formatBDT(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo Discount ({appliedPromo?.code})</span>
                  <span>-{formatBDT(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Nationwide Delivery</span>
                <span className="text-[#1E1E24] font-medium">
                  {shippingFee === 0 ? 'Free' : formatBDT(shippingFee)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-neutral-200 text-sm font-bold text-[#1E1E24]">
                <span>Total</span>
                <span>{formatBDT(totalAmount)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em] transition-colors"
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3.5 bg-white border border-neutral-300 text-xs font-semibold uppercase tracking-wider text-[#1E1E24]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="mcs-checkout-form"
                  disabled={submitting}
                  className="flex-1 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em] transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Confirming Order...' : 'Place Order'}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
