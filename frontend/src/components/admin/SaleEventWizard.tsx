'use client';

import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Cpu,
  Flame,
  Search,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { compressImageForUpload } from '@/lib/imageCompression';
import type { AdminSaleEvent, Category, Product, SaleStatus } from '@/types';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const PAGE_SIZE = 10;

interface SelectedSaleRow {
  product: Product;
  discountPercentage: number;
  saleStock: number;
  perUserLimit: number;
}

function slugifyLocal(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base || ['admin', 'new', 'api', 'sale', 'sales'].includes(base)) {
    return `${base || 'mega'}-sale`;
  }
  return base;
}

function utcToPktInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pktMs = d.getTime() + 5 * 60 * 60 * 1000;
  return new Date(pktMs).toISOString().slice(0, 16);
}

function pktInputToUtcIso(val: string): string {
  if (!val) return '';
  const d = new Date(`${val}:00+05:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

function computePreviewStatus(
  startVal: string,
  endVal: string,
  isActive: boolean
): SaleStatus {
  if (!isActive) return 'paused';
  const start = new Date(`${startVal}:00+05:00`).getTime();
  const end = new Date(`${endVal}:00+05:00`).getTime();
  const now = Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return 'scheduled';
  if (now < start) return 'scheduled';
  if (now > end) return 'ended';
  return 'live';
}

export function SaleEventWizard({ saleId }: { saleId?: string }) {
  const router = useRouter();
  const isEdit = Boolean(saleId);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');

  // Step 1: Basics
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [tagline, setTagline] = useState('');
  const [badgeText, setBadgeText] = useState('SALE');
  const [themeColor, setThemeColor] = useState('#ff6a00');
  const [bannerImage, setBannerImage] = useState('');
  const [startPkt, setStartPkt] = useState(() =>
    utcToPktInput(new Date(Date.now() + 5 * 60 * 1000).toISOString())
  );
  const [endPkt, setEndPkt] = useState(() =>
    utcToPktInput(new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString())
  );
  const [showSplash, setShowSplash] = useState(true);
  const [isActive, setIsActive] = useState(true);

  // Step 2: Products
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedSaleRow>>({});
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterBrand, setFilterBrand] = useState('');
  const [page, setPage] = useState(1);

  const [bulkDiscount, setBulkDiscount] = useState('20');
  const [bulkStock, setBulkStock] = useState('0');
  const [shortcutCat, setShortcutCat] = useState('');
  const [shortcutDiscount, setShortcutDiscount] = useState('15');

  useEffect(() => {
    let active = true;
    const requests: Promise<unknown>[] = [
      apiClient.get<{ products: Product[] }>('/admin/products'),
      apiClient.get<{ categories: Category[] }>('/categories'),
    ];
    if (saleId) {
      requests.push(apiClient.get<{ sale: AdminSaleEvent }>(`/admin/sales/${saleId}`));
    }

    Promise.all(requests)
      .then((results) => {
        if (!active) return;
        const pRes = results[0] as { data: { products: Product[] } };
        const cRes = results[1] as { data: { categories: Category[] } };
        const productsList = (pRes.data.products || []).filter((p) => p.isActive !== false);
        setAllProducts(productsList);
        setCategories(cRes.data.categories || []);

        if (saleId && results[2]) {
          const sRes = results[2] as { data: { sale: AdminSaleEvent } };
          const sale = sRes.data.sale;
          setTitle(sale.title || '');
          setSlug(sale.slug || '');
          setSlugTouched(true);
          setTagline(sale.tagline || '');
          setBadgeText(sale.badgeText || 'SALE');
          setThemeColor(sale.themeColor || '#ff6a00');
          setBannerImage(sale.bannerImage || '');
          setStartPkt(utcToPktInput(sale.startDate));
          setEndPkt(utcToPktInput(sale.endDate));
          setShowSplash(Boolean(sale.showSplash));
          setIsActive(Boolean(sale.isActive));

          const initialMap: Record<string, SelectedSaleRow> = {};
          for (const item of sale.items || []) {
            const prodObj =
              typeof item.product === 'object'
                ? item.product
                : productsList.find((p) => p._id === item.product);
            if (!prodObj) continue;
            initialMap[prodObj._id] = {
              product: prodObj,
              discountPercentage: item.discountPercentage,
              saleStock: item.saleStock || 0,
              perUserLimit: item.perUserLimit || 0,
            };
          }
          setSelectedMap(initialMap);
        }
      })
      .catch((error) => {
        if (active) setErr(formatApiError(error, 'Failed to load wizard data'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [saleId]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugifyLocal(val));
    }
  };

  const handleBannerUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    if (!ALLOWED_MIMES.has(file.type)) {
      setErr('Only JPG, PNG, and WEBP images are allowed.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErr('Image file must not exceed 5 MB.');
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressImageForUpload(file);
      const signRes = await apiClient.post<{
        signature: string;
        timestamp: number;
        apiKey: string;
        folder: string;
        uploadUrl: string;
      }>('/admin/uploads/sign', {
        fileType: compressed.type,
        fileSize: compressed.size,
      });
      const { signature, timestamp, apiKey, folder, uploadUrl } = signRes.data;
      const body = new FormData();
      body.append('file', compressed);
      body.append('api_key', apiKey);
      body.append('timestamp', String(timestamp));
      body.append('signature', signature);
      body.append('folder', folder);
      body.append('allowed_formats', 'jpg,jpeg,png,webp');

      const resp = await fetch(uploadUrl, { method: 'POST', body });
      if (!resp.ok) throw new Error('Cloudinary upload failed');
      const data = await resp.json();
      setBannerImage(data.secure_url);
    } catch (error) {
      setErr(formatApiError(error, 'Banner upload failed'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const brandOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of allProducts) {
      if (p.brand) set.add(p.brand);
    }
    return Array.from(set).sort();
  }, [allProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (filterCategory && p.category.toLowerCase() !== filterCategory.toLowerCase()) return false;
      if (filterBrand && p.brand.toLowerCase() !== filterBrand.toLowerCase()) return false;
      if (q && !`${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allProducts, search, filterCategory, filterBrand]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const pagedProducts = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, page, totalPages]);

  const toggleProductInSale = (prod: Product) => {
    setSelectedMap((prev) => {
      if (prev[prod._id]) {
        const next = { ...prev };
        delete next[prod._id];
        return next;
      }
      return {
        ...prev,
        [prod._id]: {
          product: prod,
          discountPercentage: Math.min(95, Math.max(1, Number(bulkDiscount) || 20)),
          saleStock: Math.max(0, Number(bulkStock) || 0),
          perUserLimit: 0,
        },
      };
    });
  };

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyBulkDiscount = () => {
    const pct = Math.min(95, Math.max(1, Number(bulkDiscount) || 10));
    if (checkedIds.length === 0) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const id of checkedIds) {
        const prod = allProducts.find((p) => p._id === id);
        if (!prod) continue;
        next[id] = {
          product: prod,
          discountPercentage: pct,
          saleStock: next[id]?.saleStock ?? 0,
          perUserLimit: next[id]?.perUserLimit ?? 0,
        };
      }
      return next;
    });
  };

  const applyBulkStock = () => {
    const stk = Math.max(0, Number(bulkStock) || 0);
    if (checkedIds.length === 0) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const id of checkedIds) {
        const prod = allProducts.find((p) => p._id === id);
        if (!prod) continue;
        next[id] = {
          product: prod,
          discountPercentage: next[id]?.discountPercentage ?? 20,
          saleStock: stk,
          perUserLimit: next[id]?.perUserLimit ?? 0,
        };
      }
      return next;
    });
  };

  const removeBulkChecked = () => {
    if (checkedIds.length === 0) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const id of checkedIds) delete next[id];
      return next;
    });
    setCheckedIds([]);
  };

  const addAllInCategory = () => {
    if (!shortcutCat) return;
    const pct = Math.min(95, Math.max(1, Number(shortcutDiscount) || 15));
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const p of allProducts) {
        if (p.category.toLowerCase() === shortcutCat.toLowerCase()) {
          next[p._id] = {
            product: p,
            discountPercentage: pct,
            saleStock: next[p._id]?.saleStock ?? 0,
            perUserLimit: next[p._id]?.perUserLimit ?? 0,
          };
        }
      }
      return next;
    });
  };

  const selectedRows = useMemo(() => Object.values(selectedMap), [selectedMap]);
  const maxDiscount = useMemo(
    () => selectedRows.reduce((max, r) => Math.max(max, r.discountPercentage), 0),
    [selectedRows]
  );

  const saveSale = async (mode: 'draft' | 'schedule' | 'live') => {
    setErr('');
    if (!title.trim()) {
      setErr('Sale name is required.');
      setStep(1);
      return;
    }

    let startIso = pktInputToUtcIso(startPkt);
    const endIso = pktInputToUtcIso(endPkt);
    if (mode === 'live') {
      const now = Date.now();
      const startMs = new Date(startIso).getTime();
      if (Number.isNaN(startMs) || startMs > now) {
        startIso = new Date(now - 5_000).toISOString();
      }
    }

    if (!startIso || !endIso || new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setErr('End date/time must be after start date/time.');
      setStep(1);
      return;
    }

    const payload = {
      title: title.trim(),
      slug: slug.trim() || slugifyLocal(title),
      tagline: tagline.trim(),
      badgeText: badgeText.trim() || 'SALE',
      bannerImage: bannerImage.trim(),
      themeColor: themeColor.trim() || '#ff6a00',
      startDate: startIso,
      endDate: endIso,
      isActive: mode === 'draft' ? false : true,
      showSplash,
      items: selectedRows.map((r) => ({
        product: r.product._id,
        discountPercentage: Math.min(95, Math.max(1, Number(r.discountPercentage) || 1)),
        saleStock: Math.max(0, Number(r.saleStock) || 0),
        perUserLimit: Math.max(0, Number(r.perUserLimit) || 0),
      })),
    };

    setSaving(true);
    try {
      if (isEdit && saleId) {
        await apiClient.put(`/admin/sales/${saleId}`, payload);
      } else {
        await apiClient.post('/admin/sales', payload);
      }
      router.push('/admin/sales');
    } catch (error) {
      setErr(formatApiError(error, 'Failed to save sale event'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  const computedStatus = computePreviewStatus(startPkt, endPkt, isActive);
  const sampleRow = selectedRows[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin/sales"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sale Events
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {isEdit ? `Edit Sale: ${title}` : 'Create Mega Sale Event'}
          </h1>
        </div>

        {/* 3-Step Indicator */}
        <div className="flex items-center gap-2">
          {[
            { num: 1, label: '1. Basics' },
            { num: 2, label: `2. Products (${selectedRows.length})` },
            { num: 3, label: '3. Preview & Publish' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num as 1 | 2 | 3)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                step === s.num
                  ? 'bg-[#0B4392] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* STEP 1: BASICS */}
      {step === 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div>
            <label className="block text-sm font-bold text-slate-900">
              Sale name — this appears on the whole website <span className="text-[#F45E0C]">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="e.g. 11.11 Mega Sale, Eid Dhamaka, Black Friday"
              className="mt-2 w-full rounded-xl border border-slate-300 bg-[#EFF4FF] px-4 py-3 text-lg font-bold text-slate-900 focus:border-[#0B4392] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">URL Slug</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="11-11-mega-sale"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Live URL preview: <strong className="text-blue-700">/sale/{slug || '...'}</strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Tagline</label>
              <input
                type="text"
                maxLength={160}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Unbeatable deals on laptops, GPUs & monitors"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Badge Text</label>
              <input
                type="text"
                maxLength={30}
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="SALE"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Theme Color</label>
              <div className="mt-1 flex items-center gap-3">
                <input
                  type="color"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="h-10 w-14 cursor-pointer rounded-lg border border-slate-200 p-1"
                />
                <input
                  type="text"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Start Date &amp; Time (Pakistan Time) <span className="text-[#F45E0C]">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={startPkt}
                onChange={(e) => setStartPkt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                End Date &amp; Time (Pakistan Time) <span className="text-[#F45E0C]">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={endPkt}
                onChange={(e) => setEndPkt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-blue-700">
                <UploadCloud className="h-4 w-4" />
                <span>{uploading ? 'Uploading Banner...' : 'Upload Optional Banner Image'}</span>
                <input
                  type="file"
                  className="hidden"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={handleBannerUpload}
                />
              </label>
              {bannerImage && (
                <button
                  type="button"
                  onClick={() => setBannerImage('')}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Remove Banner
                </button>
              )}
            </div>
            <input
              type="url"
              value={bannerImage}
              onChange={(e) => setBannerImage(e.target.value)}
              placeholder="Or paste banner image URL (optional — gradient fallback uses Theme Color)"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showSplash}
                onChange={(e) => setShowSplash(e.target.checked)}
                className="h-4 w-4 rounded accent-[#0B4392]"
              />
              Show open-screen popup
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-[#0B4392]"
              />
              Active (uncheck to pause)
            </label>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4392] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#093575]"
            >
              Next: Select Products
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: PRODUCTS */}
      {step === 2 && (
        <section className="space-y-5">
          {/* Bulk & Shortcut Toolbar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search products by name..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={filterCategory}
                onChange={(e) => {
                  setFilterCategory(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={filterBrand}
                onChange={(e) => {
                  setFilterBrand(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">All Brands</option>
                {brandOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* Bulk Actions for Checked Rows */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="font-semibold text-slate-500">
                Checked ({checkedIds.length}):
              </span>
              <input
                type="number"
                min={1}
                max={95}
                value={bulkDiscount}
                onChange={(e) => setBulkDiscount(e.target.value)}
                className="w-16 rounded border border-slate-200 px-2 py-1"
              />
              <button
                type="button"
                onClick={applyBulkDiscount}
                className="rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-[#0B4392] hover:bg-blue-100"
              >
                Apply % to selected
              </button>

              <input
                type="number"
                min={0}
                value={bulkStock}
                onChange={(e) => setBulkStock(e.target.value)}
                className="w-16 rounded border border-slate-200 px-2 py-1"
              />
              <button
                type="button"
                onClick={applyBulkStock}
                className="rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-200"
              >
                Set sale stock
              </button>

              <button
                type="button"
                onClick={removeBulkChecked}
                className="rounded-lg bg-red-50 px-3 py-1.5 font-semibold text-red-600 hover:bg-red-100"
              >
                Remove selected
              </button>
            </div>

            {/* Category Shortcut */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#F45E0C]" />
              <span className="font-semibold text-slate-600">Shortcut:</span>
              <span>Add all in category</span>
              <select
                value={shortcutCat}
                onChange={(e) => setShortcutCat(e.target.value)}
                className="rounded border border-slate-200 px-2 py-1"
              >
                <option value="">Choose category</option>
                {categories.map((c) => (
                  <option key={c._id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span>at</span>
              <input
                type="number"
                min={1}
                max={95}
                value={shortcutDiscount}
                onChange={(e) => setShortcutDiscount(e.target.value)}
                className="w-14 rounded border border-slate-200 px-2 py-1"
              />
              <span>%</span>
              <button
                type="button"
                onClick={addAllInCategory}
                className="rounded-lg bg-[#F45E0C] px-3 py-1 font-semibold text-white hover:bg-[#D94E04]"
              >
                Add Category
              </button>
            </div>
          </div>

          {/* Product Picker Table */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="px-3 py-3">Pick</th>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">Base Price</th>
                  <th className="px-3 py-3">In Sale?</th>
                  <th className="px-3 py-3">Discount %</th>
                  <th className="px-3 py-3">Sale Price &amp; Saving</th>
                  <th className="px-3 py-3">Sale Stock (0=Unlim)</th>
                  <th className="px-3 py-3">Per-User Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedProducts.map((p) => {
                  const row = selectedMap[p._id];
                  const isIncluded = Boolean(row);
                  const disc = row?.discountPercentage || 0;
                  const salePrice = Math.round(p.price * (1 - disc / 100));
                  const saving = p.price - salePrice;
                  const highDiscWarn = isIncluded && disc > 50;
                  const belowCostWarn =
                    isIncluded && p.costPrice !== undefined && p.costPrice > 0 && salePrice < p.costPrice;

                  return (
                    <tr key={p._id} className={isIncluded ? 'bg-blue-50/35' : ''}>
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={checkedIds.includes(p._id)}
                          onChange={() => toggleCheck(p._id)}
                          className="h-4 w-4 rounded accent-[#0B4392]"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.category} • {p.brand} • Stock: {p.stock}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-medium">Rs. {p.price.toLocaleString()}</td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => toggleProductInSale(p)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            isIncluded
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600 hover:bg-blue-100 hover:text-blue-700'
                          }`}
                        >
                          {isIncluded ? (
                            <>
                              <Check className="h-3 w-3" /> Included
                            </>
                          ) : (
                            '+ Add'
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-3">
                        {isIncluded && (
                          <input
                            type="number"
                            min={1}
                            max={95}
                            value={row.discountPercentage}
                            onChange={(e) =>
                              setSelectedMap((prev) => ({
                                ...prev,
                                [p._id]: {
                                  ...prev[p._id],
                                  discountPercentage: Number(e.target.value),
                                },
                              }))
                            }
                            className="w-16 rounded border border-blue-200 bg-white px-2 py-1 font-semibold"
                          />
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {isIncluded ? (
                          <div>
                            <div className="font-bold text-[#0B4392]">
                              Rs. {salePrice.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-emerald-700">
                              Save Rs. {saving.toLocaleString()}
                            </div>
                            {(highDiscWarn || belowCostWarn) && (
                              <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                                <AlertTriangle className="h-3 w-3" />
                                {belowCostWarn ? 'Below cost price!' : 'High discount (>50%)'}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {isIncluded && (
                          <input
                            type="number"
                            min={0}
                            value={row.saleStock}
                            onChange={(e) =>
                              setSelectedMap((prev) => ({
                                ...prev,
                                [p._id]: {
                                  ...prev[p._id],
                                  saleStock: Number(e.target.value),
                                },
                              }))
                            }
                            className="w-16 rounded border border-slate-200 bg-white px-2 py-1"
                          />
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {isIncluded && (
                          <input
                            type="number"
                            min={0}
                            value={row.perUserLimit}
                            onChange={(e) =>
                              setSelectedMap((prev) => ({
                                ...prev,
                                [p._id]: {
                                  ...prev[p._id],
                                  perUserLimit: Number(e.target.value),
                                },
                              }))
                            }
                            className="w-16 rounded border border-slate-200 bg-white px-2 py-1"
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs">
                <span className="text-slate-500">
                  Page {page} of {totalPages} ({filteredProducts.length} products)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-slate-200 px-3 py-1 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded border border-slate-200 px-3 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Basics
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4392] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#093575]"
            >
              Next: Preview &amp; Publish ({selectedRows.length})
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: PREVIEW & PUBLISH */}
      {step === 3 && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <div className="text-xs font-semibold uppercase text-slate-400">Computed Status</div>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-bold capitalize text-[#0B4392]">
                  {computedStatus}
                </span>
                <span className="text-xs text-slate-500">
                  {selectedRows.length} product(s) • Up to {maxDiscount}% OFF
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => saveSale('draft')}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => saveSale('schedule')}
                className="rounded-xl bg-[#0B4392] px-4 py-2 text-xs font-semibold text-white hover:bg-[#093575] disabled:opacity-60"
              >
                Schedule
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => saveSale('live')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F45E0C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#D94E04] disabled:opacity-60"
              >
                <Flame className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Go Live Now'}
              </button>
            </div>
          </div>

          {/* Mini Previews */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Home Banner Preview */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
              <div className="text-xs font-bold uppercase text-slate-400">Home Hero Banner Preview</div>
              <div
                className="relative overflow-hidden rounded-xl p-5 text-white"
                style={{
                  background: `linear-gradient(135deg, ${themeColor || '#ff6a00'}, #041E49)`,
                }}
              >
                <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                  {badgeText || 'SALE'}
                </span>
                <h3 className="mt-2 text-lg font-extrabold">{title || 'Sale Title'}</h3>
                <p className="mt-1 text-xs text-white/90">{tagline || 'Tagline appears here'}</p>
                <div className="mt-3 inline-block rounded-lg bg-white px-3 py-1 text-[11px] font-bold text-slate-900">
                  Shop the sale
                </div>
              </div>
            </div>

            {/* Popup Preview */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
              <div className="text-xs font-bold uppercase text-slate-400">
                Open-Screen Popup Preview
              </div>
              <div
                className="relative rounded-xl p-5 text-center text-white"
                style={{
                  background: `linear-gradient(160deg, #041229, ${themeColor || '#ff6a00'})`,
                }}
              >
                <span className="absolute right-2.5 top-2.5 rounded-full bg-white/20 p-1">
                  <X className="h-3 w-3" />
                </span>
                <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold">
                  {badgeText || 'SALE'}
                </span>
                <div className="mt-2 text-base font-extrabold">{title || 'Sale Title'}</div>
                <div className="mt-1 text-sm font-black text-amber-300">
                  UP TO {maxDiscount || 20}% OFF
                </div>
                <div className="mt-3 inline-block rounded-full bg-white px-4 py-1 text-[11px] font-bold text-slate-900">
                  Shop Now
                </div>
              </div>
            </div>

            {/* Sale Product Card Preview */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
              <div className="text-xs font-bold uppercase text-slate-400">
                Sale Product Card Preview
              </div>
              {sampleRow ? (
                <div className="relative rounded-xl border border-slate-200 p-3.5">
                  <span
                    className="absolute left-0 top-2.5 rounded-r px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: themeColor || '#ff6a00' }}
                  >
                    -{sampleRow.discountPercentage}%
                  </span>
                  <div className="flex h-20 items-center justify-center rounded-lg bg-slate-50">
                    <Cpu className="h-8 w-8 text-slate-300" />
                  </div>
                  <div className="mt-2 text-xs font-bold text-slate-900 line-clamp-1">
                    {sampleRow.product.name}
                  </div>
                  <span
                    className="mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                    style={{ backgroundColor: themeColor || '#ff6a00' }}
                  >
                    {title || 'Sale'}
                  </span>
                  <div className="mt-1.5 text-sm font-extrabold text-slate-900">
                    Rs.{' '}
                    {Math.round(
                      sampleRow.product.price * (1 - sampleRow.discountPercentage / 100)
                    ).toLocaleString()}
                  </div>
                </div>
              ) : (
                <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                  Add a product in Step 2 to preview
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Products
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
