'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Heart,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/RoleGuard';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { useAuth } from '@/context/AuthContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { Order, Product } from '@/types';

type ProfileTab = 'profile' | 'wishlist' | 'addresses' | 'settings' | 'password';

interface WishlistItem {
  _id: string;
  userEmail: string;
  productName: string;
  addedAt: string;
  product: Product | null;
}

function ProfileContent() {
  const { user, logout, refreshProfile, setAccessToken } = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param && ['profile', 'wishlist', 'addresses', 'settings', 'password'].includes(param)) {
      Promise.resolve().then(() => setActiveTab(param as ProfileTab));
    }
  }, []);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);

  // Profile fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('Pakistan');

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Wishlist & Order summary
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [wishlistBusyId, setWishlistBusyId] = useState<string | null>(null);
  const [ordersCount, setOrdersCount] = useState<number>(0);

  // Feedback
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const syncFormFromUser = useCallback(() => {
    if (!user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setGender(user.gender || '');
    setStreet(user.address?.street || '');
    setCity(user.address?.city || '');
    setPostalCode(user.address?.postalCode || '');
    setCountry(user.address?.country || 'Pakistan');
  }, [user]);

  useEffect(() => {
    Promise.resolve().then(() => syncFormFromUser());
  }, [syncFormFromUser]);

  const loadWishlist = useCallback(async () => {
    if (user?.role !== 'customer') return;
    setWishlistLoading(true);
    try {
      const res = await apiClient.get<{ items: WishlistItem[] }>('/wishlist');
      setWishlistItems(res.data.items || []);
    } catch {
      // Ignore silent load errors
    } finally {
      setWishlistLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (user?.role !== 'customer') return;
    Promise.resolve().then(() => loadWishlist());
    apiClient
      .get<{ orders: Order[] }>('/orders/my')
      .then((res) => setOrdersCount((res.data.orders || []).length))
      .catch(() => {});

    window.addEventListener('cc-wishlist-updated', loadWishlist);
    return () => window.removeEventListener('cc-wishlist-updated', loadWishlist);
  }, [user?.role, loadWishlist]);

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');
    setSavingProfile(true);
    try {
      await apiClient.put('/auth/me', {
        name: name.trim(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        gender: gender || '',
        address: {
          ...(street.trim() ? { street: street.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(postalCode.trim() ? { postalCode: postalCode.trim() } : {}),
          ...(country.trim() ? { country: country.trim() } : {}),
        },
      });
      await refreshProfile();
      setEditingProfile(false);
      setEditingAddress(false);
      setSuccessMsg('Your profile information has been updated.');
    } catch (err) {
      setErrorMsg(formatApiError(err, 'Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');
    setSavingPassword(true);
    try {
      const res = await apiClient.put<{ accessToken?: string }>('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      if (res.data?.accessToken) {
        setAccessToken(res.data.accessToken);
      }
      setCurrentPassword('');
      setNewPassword('');
      setSuccessMsg('Password changed successfully.');
    } catch (err) {
      setErrorMsg(formatApiError(err, 'Failed to change password'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRemoveWishlist = async (productId: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    setWishlistBusyId(productId);
    try {
      await apiClient.post(`/wishlist/${productId}`);
      setWishlistItems((prev) => prev.filter((item) => item.product?._id !== productId));
      window.dispatchEvent(new Event('cc-wishlist-updated'));
      setSuccessMsg('Removed item from your wishlist.');
    } catch (err) {
      setErrorMsg(formatApiError(err, 'Failed to remove item from wishlist'));
    } finally {
      setWishlistBusyId(null);
    }
  };

  const handleAddToCartFromWishlist = async (product: Product, removeAfter = false) => {
    setErrorMsg('');
    setSuccessMsg('');
    setWishlistBusyId(product._id);
    try {
      await apiClient.post('/cart', { productId: product._id, quantity: 1 });
      window.dispatchEvent(new Event('cc-cart-updated'));
      if (removeAfter) {
        await apiClient.post(`/wishlist/${product._id}`);
        setWishlistItems((prev) => prev.filter((item) => item.product?._id !== product._id));
        window.dispatchEvent(new Event('cc-wishlist-updated'));
        setSuccessMsg(`Moved "${product.name}" to your shopping cart.`);
      } else {
        setSuccessMsg(`Added "${product.name}" to your shopping cart.`);
      }
    } catch (err) {
      setErrorMsg(formatApiError(err, 'Failed to add product to cart'));
    } finally {
      setWishlistBusyId(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const initials = (user?.name || 'CC')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const formattedAddress = [
    user?.address?.street,
    user?.address?.city,
    user?.address?.postalCode,
    user?.address?.country,
  ]
    .filter(Boolean)
    .join(', ');

  const isCustomer = user?.role === 'customer';

  const navItems: Array<{
    id: ProfileTab | 'orders';
    label: string;
    icon: typeof UserIcon;
    badge?: number;
    href?: string;
    show?: boolean;
  }> = [
    { id: 'profile', label: 'My Profile', icon: UserIcon, show: true },
    { id: 'orders', label: 'My Orders', icon: Package, badge: ordersCount, href: '/orders', show: isCustomer },
    { id: 'wishlist', label: 'My Wishlist', icon: Heart, badge: wishlistItems.length, show: isCustomer },
    { id: 'addresses', label: 'Saved Addresses', icon: MapPin, show: true },
    { id: 'settings', label: 'Account Settings', icon: Settings, show: true },
    { id: 'password', label: 'Change Password', icon: KeyRound, show: true },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <StoreNavbar />

      <main className="mx-auto w-full max-w-[1224px] flex-1 px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        {/* Top Breadcrumb */}
        <div className="text-xs text-slate-500">
          <Link href="/" className="hover:text-[#0B4392]">
            Home
          </Link>{' '}
          › <span className="font-medium text-slate-700">My Account</span>
        </div>

        {/* Account Hero Header Card */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="relative flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0B4392] to-[#1D4ED8] text-xl sm:text-2xl font-extrabold text-white shadow-sm">
                {initials}
                <span
                  title="Active Account"
                  className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1220] truncate">
                    {user?.name || 'Account User'}
                  </h1>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                      user?.role === 'admin'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-50 text-[#0B4392]'
                    }`}
                  >
                    {user?.role}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500 truncate">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {user?.email}
                </p>
                {user?.createdAt && (
                  <p className="mt-0.5 text-xs text-slate-400">
                    Member since {new Date(user.createdAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Account Stats */}
            <div className="flex flex-wrap items-center gap-3">
              {isCustomer && (
                <>
                  <Link
                    href="/orders"
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 transition hover:border-blue-300 hover:bg-blue-50/60"
                  >
                    <Package className="h-4 w-4 text-[#0B4392]" />
                    <div>
                      <div className="text-xs font-medium text-slate-500">Orders</div>
                      <div className="text-sm font-bold text-slate-900">{ordersCount}</div>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveTab('wishlist')}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/60"
                  >
                    <Heart className="h-4 w-4 text-[#F45E0C]" />
                    <div>
                      <div className="text-xs font-medium text-slate-500">Wishlist</div>
                      <div className="text-sm font-bold text-slate-900">
                        {wishlistItems.length}
                      </div>
                    </div>
                  </button>
                </>
              )}
              <Link
                href={user?.role === 'admin' ? '/admin/dashboard' : '/products'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4392] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#093575]"
              >
                {user?.role === 'admin' ? 'Admin Console' : 'Continue Shopping'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* Feedback Banners */}
        {successMsg && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMsg}
            </span>
            <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMsg}
            </span>
            <button type="button" onClick={() => setErrorMsg('')} className="text-red-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 2-Column Account Dashboard */}
        <div className="grid min-w-0 gap-5 lg:grid-cols-[260px_1fr] lg:gap-6">
          {/* Account Navigation: Horizontal compact strip on Mobile/Tablet, Vertical Sidebar on Desktop */}
          <aside className="min-w-0 lg:sticky lg:top-24 h-fit">
            {/* Mobile / Tablet Compact Navigation */}
            <nav className="flex gap-2 overflow-x-auto pb-2 lg:hidden">
              {navItems
                .filter((i) => i.show)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  if (item.href) {
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs"
                      >
                        <Icon className="h-4 w-4 text-[#0B4392]" />
                        <span>{item.label}</span>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  }
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id as ProfileTab);
                        setSuccessMsg('');
                        setErrorMsg('');
                      }}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-[#0B4392] bg-[#0B4392] text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-600"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </nav>

            {/* Desktop Vertical Account Sidebar */}
            <nav className="hidden lg:block rounded-2xl border border-slate-200 bg-white p-3 shadow-xs space-y-1">
              <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Account Dashboard
              </div>
              {navItems
                .filter((i) => i.show)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  if (item.href) {
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-blue-50/70 hover:text-[#0B4392]"
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-4 w-4 text-slate-400" />
                          {item.label}
                        </span>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  }
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id as ProfileTab);
                        setSuccessMsg('');
                        setErrorMsg('');
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm transition ${
                        active
                          ? 'bg-blue-50 font-bold text-[#0B4392]'
                          : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0B4392]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-[#0B4392]' : 'text-slate-400'}`}
                        />
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            active
                              ? 'bg-[#0B4392] text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}

              <div className="my-2 border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </div>
            </nav>
          </aside>

          {/* Main Section Content */}
          <div className="min-w-0 space-y-6">
            {/* TAB 1: MY PROFILE */}
            {activeTab === 'profile' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#0B1220]">Personal Information</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {editingProfile
                        ? 'Update your editable details below and save changes.'
                        : 'Review your account identity and contact details.'}
                    </p>
                  </div>
                  {!editingProfile ? (
                    <button
                      type="button"
                      onClick={() => setEditingProfile(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4392] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#093575]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Profile
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        syncFormFromUser();
                        setEditingProfile(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {!editingProfile ? (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Full Name
                      </div>
                      <div className="mt-1.5 text-sm font-bold text-slate-900">
                        {user?.name || 'Not provided'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-100/70 p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Email Address
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          <Lock className="h-2.5 w-2.5" /> Read-only
                        </span>
                      </div>
                      <div className="mt-1.5 text-sm font-semibold text-slate-700 truncate">
                        {user?.email}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Phone Number
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <Phone className="h-3.5 w-3.5 text-[#0B4392]" />
                        {user?.phone || (
                          <span className="font-normal text-slate-400">Not provided yet</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Gender
                      </div>
                      <div className="mt-1.5 text-sm font-bold text-slate-900">
                        {user?.gender || (
                          <span className="font-normal text-slate-400">Not specified</span>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Delivery Address
                      </div>
                      <div className="mt-1.5 flex items-start gap-2 text-sm font-semibold text-slate-900">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F45E0C]" />
                        <span>
                          {formattedAddress || (
                            <span className="font-normal text-slate-400">
                              No delivery address saved yet. Click Edit Profile to add one.
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Full Name <span className="text-[#F45E0C]">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Enter your full name"
                          className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="flex items-center justify-between text-xs font-semibold text-slate-500">
                          <span>Email Address</span>
                          <span className="text-[10px] font-medium text-slate-400">Read-only</span>
                        </label>
                        <input
                          type="email"
                          disabled
                          value={user?.email || ''}
                          className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="03001234567"
                          className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Gender
                        </label>
                        <select
                          value={gender}
                          onChange={(e) => setGender(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                        >
                          <option value="">Prefer not to say</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Delivery Address
                      </h3>
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700">
                            Street Address
                          </label>
                          <input
                            type="text"
                            value={street}
                            onChange={(e) => setStreet(e.target.value)}
                            placeholder="House #, Street, Area"
                            className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            City
                          </label>
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="Lahore"
                            className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Postal Code
                          </label>
                          <input
                            type="text"
                            value={postalCode}
                            onChange={(e) => setPostalCode(e.target.value)}
                            placeholder="54000"
                            className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Country
                          </label>
                          <input
                            type="text"
                            value={country}
                            onChange={(e) => setCountry(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          syncFormFromUser();
                          setEditingProfile(false);
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="rounded-xl bg-[#F45E0C] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#D94E04] disabled:opacity-60"
                      >
                        {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {/* TAB 2: MY WISHLIST (CUSTOMERS ONLY) */}
            {activeTab === 'wishlist' && isCustomer && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-bold text-[#0B1220]">My Wishlist</h2>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#0B4392]">
                      {wishlistItems.length} {wishlistItems.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <Link
                    href="/products"
                    className="text-xs font-semibold text-[#0B4392] hover:underline"
                  >
                    Explore More Products ›
                  </Link>
                </div>

                {wishlistLoading ? (
                  <div className="mt-5 grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-4 xl:grid-cols-3">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-48 sm:h-64 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                  </div>
                ) : wishlistItems.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-10 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-[#F45E0C]">
                      <Heart className="h-7 w-7" />
                    </div>
                    <h3 className="mt-4 text-base font-bold text-slate-900">
                      Your wishlist is empty
                    </h3>
                    <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                      Save laptops, GPUs, monitors, and accessories you love while browsing so you
                      can compare prices and move them to your cart anytime.
                    </p>
                    <Link
                      href="/products"
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#F45E0C] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#D94E04]"
                    >
                      Explore Products
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ) : (
                  <div className="mt-5 grid grid-cols-2 gap-2.5 min-[380px]:gap-3 sm:gap-4 xl:grid-cols-3">
                    {wishlistItems.map((item) => {
                      const prod = item.product;
                      if (!prod) {
                        return (
                          <div
                            key={item._id}
                            className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4"
                          >
                            <div>
                              <div className="text-xs sm:text-sm font-semibold text-slate-700 truncate">
                                {item.productName}
                              </div>
                              <p className="mt-1 text-[11px] sm:text-xs text-slate-400">
                                This product is currently unavailable.
                              </p>
                            </div>
                          </div>
                        );
                      }

                      const discount = prod.discount ?? 0;
                      const finalPrice =
                        discount > 0
                          ? Math.round(prod.price * (1 - discount / 100))
                          : prod.price;
                      const primaryImage =
                        prod.images?.find((img) => img.isPrimary)?.url || prod.images?.[0]?.url;
                      const isBusy = wishlistBusyId === prod._id;

                      return (
                        <div
                          key={item._id}
                          className={`group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md sm:p-4 ${
                            isBusy ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <Link href={`/products/${prod._id}`} className="block">
                              <div className="relative flex h-24 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-slate-50/70 p-2 sm:h-36">
                                {discount > 0 && (
                                  <span className="absolute left-0 top-1.5 rounded-r bg-[#FFE4D6] px-1.5 py-0.5 text-[10px] font-bold text-[#F45E0C] sm:top-2 sm:px-2 sm:text-[11px]">
                                    -{discount}%
                                  </span>
                                )}
                                {primaryImage ? (
                                  <img
                                    src={primaryImage}
                                    alt={prod.name}
                                    className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                                  />
                                ) : (
                                  <Cpu className="h-8 w-8 sm:h-10 sm:w-10 text-slate-300" />
                                )}
                              </div>

                              <h3 className="mt-2 line-clamp-2 text-xs font-semibold text-slate-900 group-hover:text-[#0B4392] sm:mt-3 sm:text-sm">
                                {prod.name}
                              </h3>
                            </Link>

                            <div className="mt-1 flex items-center gap-1.5 text-[10px] sm:mt-1.5 sm:gap-2 sm:text-xs">
                              <span
                                className={`shrink-0 rounded-full px-1.5 py-0.5 font-semibold sm:px-2 ${
                                  prod.stock > 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-red-50 text-red-600'
                                }`}
                              >
                                {prod.stock > 0 ? `${prod.stock} ready` : 'Out'}
                              </span>
                              <span className="text-slate-400 truncate">{prod.brand}</span>
                            </div>

                            <div className="mt-2 flex flex-wrap items-baseline gap-1.5 sm:mt-2.5 sm:gap-2">
                              <span className="text-sm font-extrabold text-[#0B1220] sm:text-base">
                                Rs. {finalPrice.toLocaleString()}
                              </span>
                              {discount > 0 && (
                                <span className="text-[11px] text-slate-400 line-through sm:text-xs">
                                  Rs. {prod.price.toLocaleString()}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 sm:mt-4 sm:space-y-2 sm:pt-3">
                            <button
                              type="button"
                              disabled={prod.stock <= 0 || isBusy}
                              onClick={() => handleAddToCartFromWishlist(prod, true)}
                              className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#0B4392] px-2 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#093575] disabled:cursor-not-allowed disabled:opacity-50 sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs"
                            >
                              <ShoppingCart className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                              {prod.stock <= 0 ? 'Out of Stock' : 'Move to Cart'}
                            </button>
                            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                              <button
                                type="button"
                                disabled={prod.stock <= 0 || isBusy}
                                onClick={() => handleAddToCartFromWishlist(prod, false)}
                                className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700 transition hover:border-blue-300 hover:text-[#0B4392] disabled:opacity-50 sm:px-2.5 sm:py-1.5 sm:text-[11px]"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRemoveWishlist(prod._id)}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-1.5 py-1 text-[10px] font-semibold text-red-600 transition hover:bg-red-100 sm:px-2.5 sm:py-1.5 sm:text-[11px]"
                              >
                                <Trash2 className="h-3 w-3" />
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: SAVED ADDRESSES */}
            {activeTab === 'addresses' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#0B1220]">Saved Addresses</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Your default shipping address is automatically pre-filled during checkout.
                    </p>
                  </div>
                  {!editingAddress && (
                    <button
                      type="button"
                      onClick={() => setEditingAddress(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4392] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#093575]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {formattedAddress ? 'Edit Address' : 'Add Address'}
                    </button>
                  )}
                </div>

                {!editingAddress ? (
                  <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <span className="inline-block rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0B4392]">
                          Default Shipping Address
                        </span>
                        <div className="text-sm font-bold text-slate-900">{user?.name}</div>
                        <p className="text-sm text-slate-600">
                          {formattedAddress || 'No street, city, or postal code saved yet.'}
                        </p>
                        {user?.phone && (
                          <p className="text-xs text-slate-500">Phone: {user.phone}</p>
                        )}
                      </div>
                      <MapPin className="h-5 w-5 shrink-0 text-[#F45E0C]" />
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700">
                          Street Address
                        </label>
                        <input
                          type="text"
                          required
                          value={street}
                          onChange={(e) => setStreet(e.target.value)}
                          placeholder="House #, Street, Sector / Block"
                          className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">City</label>
                        <input
                          type="text"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Postal Code
                        </label>
                        <input
                          type="text"
                          value={postalCode}
                          onChange={(e) => setPostalCode(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Country
                        </label>
                        <input
                          type="text"
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-blue-200 bg-blue-50/20 px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          syncFormFromUser();
                          setEditingAddress(false);
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="rounded-xl bg-[#F45E0C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#D94E04] disabled:opacity-60"
                      >
                        {savingProfile ? 'Saving...' : 'Save Address'}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {/* TAB 4: ACCOUNT SETTINGS */}
            {activeTab === 'settings' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
                <div className="border-b border-slate-100 pb-4">
                  <h2 className="text-lg font-bold text-[#0B1220]">Account Settings</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Overview of your account permissions, status, and security controls.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="text-xs font-semibold uppercase text-slate-400">
                      Account Status
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Active &amp; Verified
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="text-xs font-semibold uppercase text-slate-400">
                      Account Role
                    </div>
                    <div className="mt-1.5 text-sm font-bold capitalize text-slate-900">
                      {user?.role}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-100 bg-[#F5F7FF] p-4">
                  <div>
                    <div className="text-sm font-bold text-[#0B1220]">Password &amp; Security</div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Keep your account protected with a strong unique password.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('password')}
                    className="rounded-xl bg-[#0B4392] px-4 py-2 text-xs font-semibold text-white hover:bg-[#093575]"
                  >
                    Change Password
                  </button>
                </div>
              </section>
            )}

            {/* TAB 5: CHANGE PASSWORD */}
            {activeTab === 'password' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div className="border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-[#F45E0C]" />
                    <h2 className="text-lg font-bold text-[#0B1220]">Change Password</h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Must be at least 8 characters with uppercase, lowercase, and a number.
                  </p>
                </div>

                <form onSubmit={handleChangePassword} className="mt-5 max-w-md space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 chars, upper, lower & digit"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="rounded-xl bg-[#0B4392] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#093575] disabled:opacity-60"
                  >
                    {savingPassword ? 'Updating Password...' : 'Update Password'}
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
      </main>

      <StoreFooter />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}
