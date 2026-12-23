'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  ChevronDown,
  Cpu,
  Flame,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingCart,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStoreUI } from '@/context/StoreUIContext';
import { useActiveSales } from '@/hooks/useActiveSales';
import { apiClient } from '@/lib/apiClient';
import { DEFAULT_CATEGORY_FALLBACK, resolveCategoryImage } from '@/lib/categoryImages';
import {
  getCategoryDescriptor,
  getEffectivePrice,
  getPrimaryProductImage,
  getSupportedCategories,
  scoreProductRichness,
} from '@/lib/productUtils';
import { getCached, isCacheFresh, setCached } from '@/lib/quickCache';
import type { Cart, Category, Product } from '@/types';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Products', hasMega: true },
  { href: '/offers', label: 'Offers' },
  { href: '/updates', label: 'Updates' },
  { href: '/location', label: 'Location' },
];

type NavPanelType = 'mega' | 'search' | 'mobile' | 'user';

export function StoreNavbar({ transparentOverHero }: { transparentOverHero?: boolean }) {
  const { user, logout } = useAuth();
  const { openCartDrawer } = useStoreUI();
  const { primaryLive } = useActiveSales();
  const pathname = usePathname();
  const router = useRouter();

  const isHomeHero = transparentOverHero ?? pathname === '/';

  const [scrolled, setScrolled] = useState(false);
  const [openPanel, setOpenPanel] = useState<{ type: NavPanelType; route: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [cartCount, setCartCount] = useState<number>(0);
  const [cartBump, setCartBump] = useState(false);
  const [wishlistCount, setWishlistCount] = useState<number>(0);

  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<Category[]>([]);

  const megaCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const megaOpen = openPanel?.type === 'mega' && openPanel.route === pathname;
  const searchOpen = openPanel?.type === 'search' && openPanel.route === pathname;
  const mobileMenuOpen = openPanel?.type === 'mobile' && openPanel.route === pathname;
  const userMenuOpen = openPanel?.type === 'user' && openPanel.route === pathname;

  const togglePanel = (type: NavPanelType) => {
    setOpenPanel((prev) =>
      prev && prev.type === type && prev.route === pathname ? null : { type, route: pathname }
    );
  };

  const closePanels = () => setOpenPanel(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpenPanel((prev) =>
          prev && prev.type === 'search' && prev.route === pathname
            ? null
            : { type: 'search', route: pathname }
        );
      } else if (e.key === 'Escape') {
        setOpenPanel(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setOpenPanel(null);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [userMenuOpen]);

  useEffect(() => {
    let active = true;
    const cachedProds =
      getCached<Product[]>('home:products') || getCached<Product[]>('catalog:products');
    const cachedCats = getCached<Category[]>('store:categories');
    if (cachedProds || cachedCats) {
      Promise.resolve().then(() => {
        if (!active) return;
        if (cachedProds) setCatalogProducts(cachedProds);
        if (cachedCats) setCatalogCategories(cachedCats);
      });
    }

    const prodFresh = isCacheFresh('home:products', 30_000) || isCacheFresh('catalog:products', 30_000);
    const catFresh = isCacheFresh('store:categories', 30_000);
    if (prodFresh && catFresh) {
      return () => {
        active = false;
      };
    }

    Promise.all([
      apiClient.get<{ products: Product[] }>('/products', { params: { limit: 60, sort: 'newest' } }),
      apiClient.get<{ categories: Category[] }>('/categories'),
    ])
      .then(([pRes, cRes]) => {
        if (!active) return;
        const nextProducts = pRes.data.products || [];
        const nextCategories = cRes.data.categories || [];
        setCached('home:products', nextProducts);
        setCached('store:categories', nextCategories);
        setCatalogProducts(nextProducts);
        setCatalogCategories(nextCategories);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user?.role !== 'customer') return;
    let active = true;
    const cachedCartCount = getCached<number>('cart:count');
    Promise.resolve().then(() => {
      if (active) setCartCount(cachedCartCount ?? 0);
    });

    if (!isCacheFresh('cart:count', 15_000)) {
      apiClient
        .get<{ cart: Cart }>('/cart')
        .then((res) => {
          if (!active) return;
          const nextCart = res.data.cart || { items: [], subtotal: 0 };
          const count = nextCart.items.reduce((sum, item) => sum + item.quantity, 0);
          setCached('cart:data', nextCart);
          setCached('cart:count', count);
          setCartCount(count);
        })
        .catch(() => {});
    }

    const triggerBump = () => {
      setCartBump(true);
      setTimeout(() => setCartBump(false), 500);
    };

    const onCartUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ count?: number }>).detail;
      triggerBump();
      if (typeof detail?.count === 'number') {
        setCached('cart:count', detail.count);
        setCartCount(detail.count);
        return;
      }
      apiClient
        .get<{ cart: Cart }>('/cart')
        .then((res) => {
          if (!active) return;
          const nextCart = res.data.cart || { items: [], subtotal: 0 };
          const count = nextCart.items.reduce((sum, item) => sum + item.quantity, 0);
          setCached('cart:data', nextCart);
          setCached('cart:count', count);
          setCartCount(count);
        })
        .catch(() => {});
    };

    window.addEventListener('cc-cart-updated', onCartUpdated);
    return () => {
      active = false;
      window.removeEventListener('cc-cart-updated', onCartUpdated);
    };
  }, [user]);

  useEffect(() => {
    if (user?.role !== 'customer') return;
    let active = true;
    const wishlistKey = 'store:wishlistNames:' + (user._id || user.id || user.email);
    const cachedWishlist = getCached<string[]>(wishlistKey);
    Promise.resolve().then(() => {
      if (active) setWishlistCount(cachedWishlist?.length ?? 0);
    });
    const syncWishlist = () => {
      apiClient
        .get<{ items: Array<{ productName: string }> }>('/wishlist')
        .then((res) => {
          if (!active) return;
          const names = (res.data.items || []).map((i) => i.productName);
          setCached(wishlistKey, names);
          setWishlistCount(names.length);
        })
        .catch(() => {});
    };

    if (!isCacheFresh(wishlistKey, 30_000)) {
      syncWishlist();
    }

    window.addEventListener('cc-wishlist-updated', syncWishlist);
    return () => {
      active = false;
      window.removeEventListener('cc-wishlist-updated', syncWishlist);
    };
  }, [user]);

  const displayedCartCount = user?.role === 'customer' ? cartCount : 0;
  const displayedWishlistCount = user?.role === 'customer' ? wishlistCount : 0;

  const supportedCategories = useMemo(
    () => getSupportedCategories(catalogCategories, catalogProducts),
    [catalogCategories, catalogProducts]
  );

  const topBrands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of catalogProducts) {
      if (p.brand && p.brand.trim().length > 1) {
        counts.set(p.brand.trim(), (counts.get(p.brand.trim()) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([brand]) => brand);
  }, [catalogProducts]);

  const megaSpotlight = useMemo(() => {
    if (catalogProducts.length === 0) return null;
    return [...catalogProducts].sort((a, b) => scoreProductRichness(b) - scoreProductRichness(a))[0];
  }, [catalogProducts]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedCats = q
      ? supportedCategories.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 4)
      : supportedCategories.slice(0, 4);

    const matchedProducts = q
      ? catalogProducts
          .filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              (p.brand || '').toLowerCase().includes(q) ||
              (p.category || '').toLowerCase().includes(q)
          )
          .slice(0, 5)
      : [...catalogProducts]
          .sort((a, b) => scoreProductRichness(b) - scoreProductRichness(a))
          .slice(0, 4);

    return { matchedCats, matchedProducts };
  }, [searchQuery, supportedCategories, catalogProducts]);

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = searchQuery.trim();
    closePanels();
    router.push(q ? `/products?search=${encodeURIComponent(q)}` : '/products');
  };

  const handleLogout = async () => {
    closePanels();
    await logout();
    router.push('/');
  };

  const openMegaMenu = () => {
    if (megaCloseTimerRef.current) clearTimeout(megaCloseTimerRef.current);
    setOpenPanel({ type: 'mega', route: pathname });
  };

  const scheduleCloseMegaMenu = () => {
    if (megaCloseTimerRef.current) clearTimeout(megaCloseTimerRef.current);
    megaCloseTimerRef.current = setTimeout(() => {
      setOpenPanel((prev) => (prev?.type === 'mega' ? null : prev));
    }, 180);
  };

  const useDarkTransparent = isHomeHero && !scrolled && !megaOpen && !searchOpen && !mobileMenuOpen;

  return (
    <header
      className={`${
        isHomeHero ? 'fixed inset-x-0 top-0' : 'sticky top-0'
      } z-50 transition-all duration-300 print:hidden ${
        useDarkTransparent
          ? 'border-b border-white/10 bg-[#041229]/35 text-white backdrop-blur-md'
          : 'border-b border-slate-200/80 bg-white/95 text-slate-900 shadow-[0_8px_30px_rgba(11,18,32,0.06)] backdrop-blur-xl'
      }`}
    >
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-8 sm:py-3.5">
        <Link href="/" className="group flex shrink-0 items-center gap-2 sm:gap-2.5">
          <span className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B4392] to-[#1D4ED8] text-white shadow-sm transition-transform duration-200 group-hover:scale-105">
            <Cpu className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
          </span>
          <div className="flex flex-col">
            <span
              className={`font-display text-sm sm:text-base font-bold leading-none tracking-tight transition-colors ${
                useDarkTransparent ? 'text-white' : 'text-[#0B1220]'
              }`}
            >
              Computer Channel
            </span>
            <span
              className={`mt-0.5 hidden font-mono text-[9px] uppercase tracking-[0.22em] sm:block ${
                useDarkTransparent ? 'text-slate-300' : 'text-slate-400'
              }`}
            >
              Smart Tech Store
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex xl:gap-2">
          {NAV_LINKS.map((link) => {
            const isActive =
              link.href === '/'
                ? pathname === '/'
                : pathname === link.href || pathname.startsWith(`${link.href}/`);

            if (link.hasMega) {
              return (
                <div
                  key={link.href}
                  onMouseEnter={openMegaMenu}
                  onMouseLeave={scheduleCloseMegaMenu}
                  className="relative"
                >
                  <div className="flex items-center">
                    <Link
                      href={link.href}
                      className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                        isActive || megaOpen
                          ? useDarkTransparent
                            ? 'bg-white/15 font-semibold text-white'
                            : 'bg-blue-50 font-semibold text-[#0B4392]'
                          : useDarkTransparent
                            ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1220]'
                      }`}
                    >
                      <span>{link.label}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          megaOpen ? 'rotate-180 text-[#F45E0C]' : ''
                        }`}
                      />
                    </Link>
                  </div>
                </div>
              );
            }

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                  isActive
                    ? useDarkTransparent
                      ? 'bg-white/15 font-semibold text-white'
                      : 'bg-blue-50 font-semibold text-[#0B4392]'
                    : useDarkTransparent
                      ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1220]'
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          {primaryLive && (
            <Link
              href={`/sale/${primaryLive.slug}`}
              title={primaryLive.title}
              className="ml-1 inline-flex max-w-[175px] items-center gap-1.5 truncate rounded-full bg-gradient-to-r from-[#F45E0C] to-[#ff6a00] px-3.5 py-1 text-xs font-bold text-white shadow-xs transition hover:scale-105"
            >
              <Flame className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{primaryLive.title}</span>
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => togglePanel('search')}
            aria-label="Search products"
            className={`inline-flex items-center gap-2 rounded-full border p-2 lg:px-3 lg:py-1.5 text-xs font-medium transition ${
              useDarkTransparent
                ? 'border-white/15 bg-white/10 text-slate-200 hover:border-white/30 hover:bg-white/15 hover:text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Search className="h-4 w-4" />
            <span className="hidden lg:inline">Search</span>
            <kbd
              className={`hidden rounded px-1.5 py-0.5 font-mono text-[10px] xl:inline ${
                useDarkTransparent
                  ? 'bg-white/10 text-slate-300'
                  : 'border border-slate-200 bg-white text-slate-400'
              }`}
            >
              ⌘K
            </kbd>
          </button>

          {user?.role !== 'admin' && (
            <Link
              href={user ? '/profile?tab=wishlist' : `/login?next=${encodeURIComponent('/profile?tab=wishlist')}`}
              aria-label="Wishlist"
              className={`relative hidden min-[400px]:inline-flex rounded-full p-2 transition ${
                useDarkTransparent
                  ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B4392]'
              }`}
            >
              <Heart className="h-5 w-5" />
              {displayedWishlistCount > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0B4392] px-1 text-[10px] font-bold text-white ring-2 ${
                    useDarkTransparent ? 'ring-[#041229]' : 'ring-white'
                  }`}
                >
                  {displayedWishlistCount}
                </span>
              )}
            </Link>
          )}

          {user?.role !== 'admin' &&
            (user ? (
              <button
                type="button"
                onClick={openCartDrawer}
                aria-label="Open shopping cart"
                className={`relative rounded-full p-2 transition ${cartBump ? 'animate-cc-cart-bump' : ''} ${
                  useDarkTransparent
                    ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1220]'
                }`}
              >
                <ShoppingCart className="h-5 w-5" />
                {displayedCartCount > 0 && (
                  <span
                    className={`absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#F45E0C] px-1 text-[10px] font-bold text-white shadow-xs ${
                      cartBump ? 'ring-4 ring-[#F45E0C]/35' : ''
                    }`}
                  >
                    {displayedCartCount}
                  </span>
                )}
              </button>
            ) : (
              <Link
                href="/login?next=/cart"
                aria-label="Shopping cart"
                className={`relative rounded-full p-2 transition ${
                  useDarkTransparent
                    ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1220]'
                }`}
              >
                <ShoppingCart className="h-5 w-5" />
              </Link>
            ))}

          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => togglePanel('user')}
              aria-label="Account menu"
              className={`flex items-center gap-1.5 rounded-full p-2 transition ${
                useDarkTransparent
                  ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <UserIcon className="h-5 w-5" />
              {user && (
                <span
                  className={`hidden max-w-24 truncate text-xs font-semibold sm:inline ${
                    useDarkTransparent ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {user.name}
                </span>
              )}
            </button>

            {userMenuOpen && (
              <div className="animate-cc-dropdown absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-slate-200/90 bg-white p-2 text-slate-900 shadow-2xl">
                {!user ? (
                  <>
                    <div className="px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      Account Access
                    </div>
                    <Link
                      href="/login"
                      onClick={closePanels}
                      className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/register"
                      onClick={closePanels}
                      className="mt-1 block rounded-xl bg-orange-50 px-3 py-2 text-sm font-semibold text-[#F45E0C] hover:bg-orange-100"
                    >
                      Create Customer Account
                    </Link>
                  </>
                ) : user.role === 'admin' ? (
                  <>
                    <div className="px-3 py-1.5 text-xs text-slate-400">
                      Signed in as <strong className="text-slate-800">Admin</strong>
                    </div>
                    <Link
                      href="/admin/dashboard"
                      onClick={closePanels}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#0B4392] hover:bg-blue-50"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Admin Dashboard
                    </Link>
                    <Link
                      href="/profile"
                      onClick={closePanels}
                      className="block rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Profile &amp; Password
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </>
                ) : (
                  <>
                    <div className="truncate px-3 py-1.5 text-xs text-slate-400">
                      {user.email}
                    </div>
                    <Link
                      href="/dashboard"
                      onClick={closePanels}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#0B4392] hover:bg-blue-50"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      My Dashboard
                    </Link>
                    <Link
                      href="/orders"
                      onClick={closePanels}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Package className="h-4 w-4" />
                      My Orders
                    </Link>
                    <Link
                      href="/profile?tab=wishlist"
                      onClick={closePanels}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2">
                        <Heart className="h-4 w-4 text-[#F45E0C]" />
                        Wishlist
                      </span>
                      {displayedWishlistCount > 0 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                          {displayedWishlistCount}
                        </span>
                      )}
                    </Link>
                    <Link
                      href="/profile"
                      onClick={closePanels}
                      className="block rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Profile &amp; Address
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => togglePanel('mobile')}
            className={`rounded-full p-2 lg:hidden ${
              useDarkTransparent
                ? 'text-white hover:bg-white/10'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Animated Dropdown Mega Menu */}
      {megaOpen && (
        <div
          onMouseEnter={openMegaMenu}
          onMouseLeave={scheduleCloseMegaMenu}
          className="animate-cc-dropdown hidden border-t border-slate-200/80 bg-white/98 text-slate-900 shadow-[0_24px_60px_rgba(11,18,32,0.12)] backdrop-blur-xl md:block"
        >
          <div className="mx-auto grid max-w-[1320px] gap-8 px-8 py-7 lg:grid-cols-[1.4fr_0.8fr_1fr]">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Hardware Categories
                </span>
                <Link
                  href="/products"
                  onClick={closePanels}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4392] hover:text-[#F45E0C]"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {supportedCategories.slice(0, 6).map((cat) => {
                  const thumb = resolveCategoryImage(cat.name, cat.imageUrl || cat.sampleImage);
                  const desc = getCategoryDescriptor(cat.name);
                  return (
                    <Link
                      key={cat._id}
                      href={`/products?category=${encodeURIComponent(cat.name)}`}
                      onClick={closePanels}
                      className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 transition hover:border-blue-200 hover:bg-blue-50/50"
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#061838]">
                        <img
                          src={thumb}
                          alt={cat.name}
                          onError={(e) => {
                            if (e.currentTarget.src !== DEFAULT_CATEGORY_FALLBACK) {
                              e.currentTarget.src = DEFAULT_CATEGORY_FALLBACK;
                            }
                          }}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900 group-hover:text-[#0B4392]">
                          {cat.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {cat.productCount > 0
                            ? `${cat.productCount} live item${cat.productCount === 1 ? '' : 's'}`
                            : desc.eyebrow}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="border-l border-slate-100 pl-6">
              <div className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                Stocked Brands
              </div>
              <div className="flex flex-wrap gap-2">
                {topBrands.map((brand) => (
                  <Link
                    key={brand}
                    href={`/products?brand=${encodeURIComponent(brand)}`}
                    onClick={closePanels}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0B4392] hover:bg-[#0B4392] hover:text-white"
                  >
                    {brand}
                  </Link>
                ))}
              </div>
              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs">
                <Link
                  href="/offers"
                  onClick={closePanels}
                  className="flex items-center justify-between font-semibold text-slate-700 hover:text-[#F45E0C]"
                >
                  <span>Active Offers &amp; Deals</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/updates"
                  onClick={closePanels}
                  className="flex items-center justify-between font-semibold text-slate-700 hover:text-[#0B4392]"
                >
                  <span>Daily Stock Announcements</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {megaSpotlight && (
              <Link
                href={`/products/${megaSpotlight._id}`}
                onClick={closePanels}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#041229] to-[#0B4392] p-5 text-white shadow-md"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-200">
                    <Sparkles className="h-3 w-3" /> Spotlight
                  </span>
                  <span className="font-mono text-xs text-blue-200">{megaSpotlight.brand}</span>
                </div>
                <div className="my-3 flex items-center gap-4">
                  <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-white/10 p-2">
                    {getPrimaryProductImage(megaSpotlight) ? (
                      <img
                        src={getPrimaryProductImage(megaSpotlight) || ''}
                        alt={megaSpotlight.name}
                        className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <Cpu className="h-9 w-9 text-blue-200" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-sm font-bold leading-snug">
                      {megaSpotlight.name}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-[#F45E0C]">
                      Rs. {getEffectivePrice(megaSpotlight).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs font-semibold text-blue-100 group-hover:text-white">
                  Inspect configuration <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Interactive Search Overlay with Live Suggestions */}
      {searchOpen && (
        <div className="animate-cc-dropdown border-t border-slate-200/80 bg-white text-slate-900 shadow-2xl">
          <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search laptops, desktops, gaming rigs, brands..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4392] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#0B4392] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#093575]"
              >
                Search
              </button>
              <button
                type="button"
                onClick={closePanels}
                aria-label="Close search"
                className="rounded-xl border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-4 grid gap-5 sm:grid-cols-[0.9fr_1.4fr]">
              <div>
                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  Matching Categories
                </div>
                {searchSuggestions.matchedCats.length === 0 ? (
                  <p className="text-xs text-slate-400">No matching categories</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {searchSuggestions.matchedCats.map((c) => (
                      <Link
                        key={c._id}
                        href={`/products?category=${encodeURIComponent(c.name)}`}
                        onClick={closePanels}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0B4392] hover:bg-blue-50 hover:text-[#0B4392]"
                      >
                        {c.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  {searchQuery.trim() ? 'Live Hardware Matches' : 'Popular in Inventory'}
                </div>
                {searchSuggestions.matchedProducts.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No direct matches. Press Enter to search full catalog.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {searchSuggestions.matchedProducts.map((p) => {
                      const img = getPrimaryProductImage(p);
                      return (
                        <Link
                          key={p._id}
                          href={`/products/${p._id}`}
                          onClick={closePanels}
                          className="flex items-center justify-between gap-3 rounded-xl border border-transparent px-2.5 py-2 transition hover:border-slate-200 hover:bg-slate-50"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-white p-1">
                              {img ? (
                                <img
                                  src={img}
                                  alt={p.name}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <Cpu className="h-4 w-4 text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-slate-900">
                                {p.name}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {p.brand} · {p.category}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-bold text-[#0B4392]">
                            Rs. {getEffectivePrice(p).toLocaleString()}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Elegant Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="animate-cc-dropdown border-t border-slate-200 bg-white text-slate-900 shadow-2xl lg:hidden">
          <nav className="max-h-[78vh] space-y-4 overflow-y-auto px-4 py-5">
            {primaryLive && (
              <Link
                href={`/sale/${primaryLive.slug}`}
                onClick={closePanels}
                className="flex items-center justify-between rounded-xl bg-gradient-to-r from-[#F45E0C] to-[#ff6a00] px-4 py-3 text-sm font-bold text-white"
              >
                <span className="flex items-center gap-2 truncate">
                  <Flame className="h-4 w-4 shrink-0" />
                  {primaryLive.title}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            )}

            <div className="space-y-1">
              {NAV_LINKS.map((link) => {
                const isActive =
                  link.href === '/'
                    ? pathname === '/'
                    : pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={closePanels}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                      isActive ? 'bg-blue-50 text-[#0B4392]' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{link.label}</span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </Link>
                );
              })}
              {user?.role !== 'admin' && (
                <Link
                  href={user ? '/profile?tab=wishlist' : `/login?next=${encodeURIComponent('/profile?tab=wishlist')}`}
                  onClick={closePanels}
                  className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2">
                    <Heart className="h-4 w-4 text-[#F45E0C]" />
                    Wishlist
                  </span>
                  {displayedWishlistCount > 0 && (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#0B4392]">
                      {displayedWishlistCount}
                    </span>
                  )}
                </Link>
              )}
            </div>

            {supportedCategories.length > 0 && (
              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2 px-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  Browse Categories
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {supportedCategories.slice(0, 6).map((cat) => (
                    <Link
                      key={cat._id}
                      href={`/products?category=${encodeURIComponent(cat.name)}`}
                      onClick={closePanels}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
