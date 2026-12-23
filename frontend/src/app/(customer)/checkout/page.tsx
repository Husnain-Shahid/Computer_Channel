'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Cpu,
  Loader2,
  MapPin,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { Cart, Order } from '@/types';

const PROVINCES = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Islamabad Capital Territory',
  'Balochistan',
  'Azad Kashmir',
  'Gilgit-Baltistan',
];

export default function CheckoutPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<1 | 2>(1);
  const [cart, setCart] = useState<Cart>({ items: [], subtotal: 0 });
  const [itemsOpen, setItemsOpen] = useState(true);

  const [fullName, setFullName] = useState(() => user?.name || '');
  const [street, setStreet] = useState(() => user?.address?.street || '');
  const [area, setArea] = useState('');
  const [city, setCity] = useState(() => user?.address?.city || '');
  const [province, setProvince] = useState('');
  const [postalCode, setPostalCode] = useState(() => user?.address?.postalCode || '');
  const [country, setCountry] = useState(() => user?.address?.country || 'Pakistan');
  const [phone, setPhone] = useState(() => user?.phone || '');
  const [deliveryMethod, setDeliveryMethod] = useState<'standard' | 'pickup'>('standard');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get<{ cart: Cart }>('/cart')
      .then((res) => setCart(res.data.cart || { items: [], subtotal: 0 }))
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  const combinedStreet =
    deliveryMethod === 'pickup'
      ? 'Store Pickup - Shop #14, Hafeez Center'
      : [street.trim(), area.trim(), province].filter(Boolean).join(', ');

  const handleStep1Next = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    if (deliveryMethod === 'standard' && (!street.trim() || !city.trim())) {
      setError('Please enter your street address and city.');
      return;
    }
    if (!phone.trim()) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await apiClient.post<{ order: Order }>('/orders', {
        shippingAddress: {
          street: combinedStreet || 'Store Pickup',
          city: deliveryMethod === 'pickup' ? city.trim() || 'Lahore' : city.trim(),
          postalCode: postalCode.trim(),
          country: country.trim() || 'Pakistan',
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        },
      });
      window.dispatchEvent(new Event('cc-cart-updated'));
      router.replace(`/orders/${res.data.order._id}?confirmed=1`);
    } catch (err) {
      setError(formatApiError(err, 'Order placement failed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-64 animate-pulse rounded-2xl bg-[#F5F7FF]" />
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm text-slate-500">
          Your cart is empty. Add products before checking out.
        </p>
        <Link
          href="/products"
          className="mt-4 inline-block rounded-full bg-[#0B4392] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#093575]"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Title + 2-Step Progress (matching reference) */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs text-slate-500">
            <Link href="/" className="hover:text-[#0B4392]">
              Home
            </Link>{' '}
            ›{' '}
            <Link href="/cart" className="hover:text-[#0B4392]">
              Shopping Cart
            </Link>{' '}
            › <span className="font-medium text-slate-700">Checkout Process</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1220]">
              Checkout
            </h1>
            {user && (
              <Link
                href="/profile"
                className="rounded-full border border-[#0B4392] px-4 py-1 text-xs font-semibold text-[#0B4392] transition hover:bg-blue-50"
              >
                {user.name}
              </Link>
            )}
          </div>
        </div>

        {/* 2-Step Progress Stepper */}
        <div className="flex items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setStep(1)}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                step === 1
                  ? 'border-[#0B4392] bg-white text-[#0B4392]'
                  : 'border-[#0B4392] bg-[#0B4392] text-white'
              }`}
            >
              <Check className="h-4 w-4" />
            </span>
            <span className="text-xs font-semibold text-[#0B1220]">Shipping</span>
          </button>

          <div
            className={`mb-5 h-0.5 w-20 sm:w-28 transition-colors ${
              step === 2 ? 'bg-[#0B4392]' : 'bg-slate-200'
            }`}
          />

          <div className="flex flex-col items-center gap-1.5">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                step === 2
                  ? 'border-[#0B4392] bg-[#0B4392] text-white'
                  : 'border-slate-300 bg-white text-slate-400'
              }`}
            >
              2
            </span>
            <span
              className={`text-xs font-semibold ${
                step === 2 ? 'text-[#0B1220]' : 'text-slate-400'
              }`}
            >
              Review &amp; Confirm
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 2-Column Checkout Body */}
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        {/* Left Column: Step 1 Shipping Form OR Step 2 Review & Confirm */}
        <div>
          {step === 1 ? (
            <form onSubmit={handleStep1Next} className="space-y-6">
              <div className="border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-[#0B1220]">Shipping Address</h2>
              </div>

              <div className="space-y-4 max-w-xl">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Email Address <span className="text-[#F45E0C]">*</span>
                  </label>
                  <input
                    type="email"
                    disabled
                    value={user?.email || ''}
                    className="mt-1.5 w-full cursor-not-allowed rounded-md border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-600"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Order confirmation &amp; invoice will be linked to your account.
                  </p>
                </div>

                <div className="border-t border-slate-200 pt-4 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Full Name <span className="text-[#F45E0C]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Street Address <span className="text-[#F45E0C]">*</span>
                    </label>
                    <input
                      type="text"
                      required={deliveryMethod === 'standard'}
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="House #, Street Name"
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder="Apartment, Sector, Block or Landmark (optional)"
                      className="mt-2.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      City <span className="text-[#F45E0C]">*</span>
                    </label>
                    <input
                      type="text"
                      required={deliveryMethod === 'standard'}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Lahore"
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      State / Province
                    </label>
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-700 focus:border-[#0B4392] focus:outline-none"
                    >
                      <option value="">Please select a province</option>
                      {PROVINCES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Zip / Postal Code
                    </label>
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="54000"
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Country <span className="text-[#F45E0C]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Phone Number <span className="text-[#F45E0C]">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03001234567"
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery Method Radio Options (matching reference bottom section) */}
              <div className="border-t border-slate-200 pt-5 space-y-4">
                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="deliveryMethod"
                      checked={deliveryMethod === 'standard'}
                      onChange={() => setDeliveryMethod('standard')}
                      className="mt-1 h-4 w-4 accent-[#0B4392]"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">Standard Delivery</div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Nationwide courier delivery. Shop staff will confirm dispatch details.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 shrink-0">Free</span>
                </label>

                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="deliveryMethod"
                      checked={deliveryMethod === 'pickup'}
                      onChange={() => setDeliveryMethod('pickup')}
                      className="mt-1 h-4 w-4 accent-[#0B4392]"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">Pickup from store</div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Shop #14, Hafeez Center, Gulberg III, Lahore
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 shrink-0">Rs. 0</span>
                </label>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="rounded-full bg-[#0B4392] px-12 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#093575]"
                >
                  Next
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-[#0B1220]">Review &amp; Confirm Order</h2>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4392] hover:underline"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Edit Shipping
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-[#F45E0C]" />
                    Shipping To
                  </div>
                  <div className="text-sm font-bold text-slate-900">{fullName}</div>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {combinedStreet}
                    {city ? `, ${city}` : ''}
                    {postalCode ? ` (${postalCode})` : ''}
                    {country ? `, ${country}` : ''}
                  </p>
                  <p className="text-xs font-medium text-slate-700">Phone: {phone}</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-400">
                    <Truck className="h-3.5 w-3.5 text-[#0B4392]" />
                    Delivery &amp; Payment
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {deliveryMethod === 'pickup' ? 'In-Store Pickup (Hafeez Center)' : 'Standard Courier Delivery'}
                  </div>
                  <p className="text-xs text-slate-600">
                    Cash on Delivery / Store Invoice Verification
                  </p>
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Atomic stock reservation on confirmation
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handlePlaceOrder}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F45E0C] px-10 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#D94E04] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Placing Order...' : 'Place Order'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: #F5F7FF Order Summary Panel (matching reference) */}
        <aside className="h-fit rounded-xl border border-blue-100/80 bg-[#F5F7FF] p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B1220]">Order Summary</h2>

          <div className="border-t border-slate-200/80 pt-3">
            <button
              type="button"
              onClick={() => setItemsOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-semibold text-slate-700"
            >
              <span>
                {totalItems} {totalItems === 1 ? 'Item' : 'Items'} in Cart
              </span>
              {itemsOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </button>

            {itemsOpen && (
              <div className="mt-4 space-y-3.5">
                {cart.items.map((item) => (
                  <div key={item.product._id} className="flex items-start gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-1">
                      {item.product.images?.[0]?.url ? (
                        <img
                          src={item.product.images[0].url}
                          alt={item.product.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Cpu className="h-6 w-6 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-medium text-slate-800">
                        {item.product.name}
                      </div>
                      {item.product.sale && (
                        <span
                          className="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: item.product.sale.themeColor || '#ff6a00' }}
                        >
                          {item.product.sale.title}
                        </span>
                      )}
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span className="text-slate-400">Qty {item.quantity}</span>
                        <span className="font-bold text-slate-900">
                          Rs. {(item.lineTotal ?? 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-200/80 pt-3 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-900">
                Rs. {(cart.subtotal ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Shipping</span>
              <span className="font-semibold text-emerald-700">Free</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200/80 pt-2.5">
              <span className="text-sm font-bold text-[#0B1220]">Order Total</span>
              <span className="text-base font-extrabold text-[#0B4392]">
                Rs. {(cart.subtotal ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
