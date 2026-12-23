'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Search,
  Sparkles,
  Tag,
  UploadCloud,
  X,
} from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { compressImageForUpload } from '@/lib/imageCompression';
import {
  getOfferStatus,
  pktInputToUtcIso,
  slugifyOfferLocal,
  utcToPktInput,
} from '@/lib/offerUtils';
import type { Category, Offer, Product } from '@/types';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const QUICK_DISCOUNTS = [5, 10, 15, 20, 25, 30, 50];
const PAGE_SIZE = 10;

interface PreviewConflict {
  type: 'product_discount' | 'sale' | 'offer';
  title: string;
  discount: number;
  wins: boolean;
}

interface PreviewItemResult {
  productId: string;
  basePrice: number;
  priceWithOffer: number;
  saving: number;
  conflicts: PreviewConflict[];
}

export function OfferForm({ offerId }: { offerId?: string }) {
  const router = useRouter();
  const isEdit = Boolean(offerId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ text: string; viewSlug?: string } | null>(null);

  // Basics
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    available: boolean;
    suggestion: string;
  }>({ checking: false, available: true, suggestion: '' });
  const [description, setDescription] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [themeColor, setThemeColor] = useState('#0B4392');

  // Discount & Schedule
  const [discountPercentage, setDiscountPercentage] = useState(15);
  const [originalLiveDiscount, setOriginalLiveDiscount] = useState<number | null>(null);
  const [wasInitiallyLive, setWasInitiallyLive] = useState(false);
  const [startPkt, setStartPkt] = useState(() =>
    utcToPktInput(new Date().toISOString())
  );
  const [endPkt, setEndPkt] = useState(() =>
    utcToPktInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString())
  );
  const [isActive, setIsActive] = useState(true);

  // Products
  const [storeWide, setStoreWide] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [otherOfferProductIds, setOtherOfferProductIds] = useState<Set<string>>(new Set());

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterBrand, setFilterBrand] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyNotInOtherOffer, setOnlyNotInOtherOffer] = useState(false);
  const [shortcutCat, setShortcutCat] = useState('');
  const [page, setPage] = useState(1);

  // Preview conflicts from backend A6b
  const [previewSummary, setPreviewSummary] = useState({ willGetOffer: 0, beatenCount: 0 });
  const [previewMap, setPreviewMap] = useState<Record<string, PreviewItemResult>>({});

  // Unsaved changes & live discount confirmation modal
  const [dirty, setDirty] = useState(false);
  const [discountConfirmModal, setDiscountConfirmModal] = useState<{
    publishMode: 'draft' | 'publish';
  } | null>(null);
  const initialLoadedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const reqs: Promise<unknown>[] = [
      apiClient.get<{ products: Product[] }>('/admin/products'),
      apiClient.get<{ categories: Category[] }>('/categories'),
      apiClient.get<{ offers: Offer[] }>('/admin/offers?limit=100'),
    ];
    if (offerId) {
      reqs.push(apiClient.get<{ offer: Offer }>(`/admin/offers/${offerId}`));
    }

    Promise.all(reqs)
      .then((results) => {
        if (!active) return;
        const pRes = results[0] as { data: { products: Product[] } };
        const cRes = results[1] as { data: { categories: Category[] } };
        const oListRes = results[2] as { data: { offers: Offer[] } };

        const prods = (pRes.data.products || []).filter((p) => p.isActive !== false);
        setAllProducts(prods);
        setCategories(cRes.data.categories || []);

        const usedInOther = new Set<string>();
        for (const o of oListRes.data.offers || []) {
          if (offerId && o._id === offerId) continue;
          if (o.status === 'live' || o.status === 'scheduled') {
            for (const ap of o.applicableProducts || []) {
              usedInOther.add(typeof ap === 'string' ? ap : ap._id);
            }
          }
        }
        setOtherOfferProductIds(usedInOther);

        if (offerId && results[3]) {
          const oRes = results[3] as { data: { offer: Offer } };
          const off = oRes.data.offer;
          setTitle(off.title || '');
          setSlug(off.slug || '');
          setSlugTouched(true);
          setDescription(off.description || '');
          setBannerImage(off.bannerImage || '');
          setThemeColor(off.themeColor || '#0B4392');
          setDiscountPercentage(off.discountPercentage || 10);
          setStartPkt(utcToPktInput(off.startDate));
          setEndPkt(utcToPktInput(off.endDate));
          setIsActive(Boolean(off.isActive));

          const liveNow = off.status === 'live' || getOfferStatus(off) === 'live';
          setWasInitiallyLive(liveNow);
          if (liveNow) setOriginalLiveDiscount(off.discountPercentage);

          const appIds = (off.applicableProducts || []).map((ap) =>
            typeof ap === 'string' ? ap : ap._id
          );
          if (appIds.length === 0) {
            setStoreWide(true);
            setSelectedIds([]);
          } else {
            setStoreWide(false);
            setSelectedIds(appIds);
          }
        }
        setTimeout(() => {
          initialLoadedRef.current = true;
        }, 50);
      })
      .catch((error) => {
        if (active) setErr(formatApiError(error, 'Failed to load offer form'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [offerId]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Debounced slug uniqueness check
  useEffect(() => {
    if (!slug.trim()) return;
    const t = setTimeout(async () => {
      setSlugStatus((prev) => ({ ...prev, checking: true }));
      try {
        const res = await apiClient.get<{ available: boolean; suggestion: string }>(
          '/admin/offers/slug-check',
          { params: { slug: slug.trim(), ...(offerId ? { excludeId: offerId } : {}) } }
        );
        setSlugStatus({
          checking: false,
          available: res.data.available,
          suggestion: res.data.suggestion,
        });
      } catch {
        setSlugStatus((prev) => ({ ...prev, checking: false }));
      }
    }, 300);
    return () => clearTimeout(t);
  }, [slug, offerId]);

  // Debounced conflict preview from backend A6b
  useEffect(() => {
    if (storeWide || selectedIds.length === 0) {
      setPreviewSummary({ willGetOffer: 0, beatenCount: 0 });
      setPreviewMap({});
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.post<{
          summary: { willGetOffer: number; beatenCount: number };
          items: PreviewItemResult[];
        }>('/admin/offers/preview', {
          discountPercentage: Math.min(95, Math.max(1, Number(discountPercentage) || 1)),
          startDate: pktInputToUtcIso(startPkt) || undefined,
          endDate: pktInputToUtcIso(endPkt) || undefined,
          productIds: selectedIds,
          storeWide: false,
          ...(offerId ? { ignoreOfferId: offerId } : {}),
        });
        setPreviewSummary(res.data.summary);
        const map: Record<string, PreviewItemResult> = {};
        for (const item of res.data.items || []) {
          map[item.productId] = item;
        }
        setPreviewMap(map);
      } catch {
        // Ignore transient preview errors
      }
    }, 250);
    return () => clearTimeout(t);
  }, [discountPercentage, startPkt, endPkt, selectedIds, storeWide, offerId]);

  const markDirty = () => {
    if (initialLoadedRef.current) setDirty(true);
  };

  const handleTitleChange = (val: string) => {
    markDirty();
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugifyOfferLocal(val));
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
      markDirty();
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
    const min = minPrice !== '' ? Number(minPrice) : null;
    const max = maxPrice !== '' ? Number(maxPrice) : null;
    return allProducts.filter((p) => {
      if (filterCategory && p.category.toLowerCase() !== filterCategory.toLowerCase()) return false;
      if (filterBrand && p.brand.toLowerCase() !== filterBrand.toLowerCase()) return false;
      if (min !== null && !Number.isNaN(min) && p.price < min) return false;
      if (max !== null && !Number.isNaN(max) && p.price > max) return false;
      if (onlyNotInOtherOffer && otherOfferProductIds.has(p._id)) return false;
      if (q && !`${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [
    allProducts,
    search,
    filterCategory,
    filterBrand,
    minPrice,
    maxPrice,
    onlyNotInOtherOffer,
    otherOfferProductIds,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const pagedProducts = useMemo(() => {
    const safe = Math.min(page, totalPages);
    return filteredProducts.slice((safe - 1) * PAGE_SIZE, safe * PAGE_SIZE);
  }, [filteredProducts, page, totalPages]);

  const selectedProductsList = useMemo(
    () => allProducts.filter((p) => selectedIds.includes(p._id)),
    [allProducts, selectedIds]
  );

  const toggleProduct = (id: string) => {
    markDirty();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllMatching = () => {
    markDirty();
    setSelectedIds((prev) => {
      const set = new Set(prev);
      for (const p of filteredProducts) set.add(p._id);
      return Array.from(set);
    });
  };

  const addAllInCategory = () => {
    if (!shortcutCat) return;
    markDirty();
    setSelectedIds((prev) => {
      const set = new Set(prev);
      for (const p of allProducts) {
        if (p.category.toLowerCase() === shortcutCat.toLowerCase()) set.add(p._id);
      }
      return Array.from(set);
    });
  };

  const applyDatePreset = (preset: 'start_now' | '1d' | '3d' | '7d' | 'eom') => {
    markDirty();
    const now = new Date();
    if (preset === 'start_now') {
      setStartPkt(utcToPktInput(now.toISOString()));
      return;
    }
    const baseMs = Math.max(
      now.getTime(),
      new Date(pktInputToUtcIso(startPkt) || now.toISOString()).getTime()
    );
    let endMs = baseMs;
    if (preset === '1d') endMs = baseMs + 1 * 86400_000;
    if (preset === '3d') endMs = baseMs + 3 * 86400_000;
    if (preset === '7d') endMs = baseMs + 7 * 86400_000;
    if (preset === 'eom') {
      const d = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 0);
      endMs = d.getTime();
    }
    setEndPkt(utcToPktInput(new Date(endMs).toISOString()));
  };

  const liveComputedStatus = useMemo(() => {
    const s = pktInputToUtcIso(startPkt);
    const e = pktInputToUtcIso(endPkt);
    if (!s || !e) return 'scheduled';
    return getOfferStatus({ isActive, startDate: s, endDate: e });
  }, [startPkt, endPkt, isActive]);

  const endInPast = useMemo(() => {
    const e = pktInputToUtcIso(endPkt);
    return e ? new Date(e).getTime() < Date.now() : false;
  }, [endPkt]);

  const performSave = async (publishMode: 'draft' | 'publish') => {
    setErr('');
    const nextErrors: Record<string, string> = {};
    if (!title.trim() || title.trim().length < 2) {
      nextErrors.title = 'Offer name must be at least 2 characters.';
    }
    const startIso = pktInputToUtcIso(startPkt);
    const endIso = pktInputToUtcIso(endPkt);
    if (!startIso || !endIso || new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      nextErrors.schedule = 'End date/time must be after start date/time.';
    }
    if (!storeWide && selectedIds.length === 0) {
      nextErrors.products = 'Select at least one product or choose All products (store-wide).';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setErr('Please fix the highlighted fields before saving.');
      return;
    }
    setFieldErrors({});

    const payload = {
      title: title.trim(),
      slug: slug.trim() || slugifyOfferLocal(title),
      description: description.trim(),
      discountPercentage: Math.min(95, Math.max(1, Number(discountPercentage) || 1)),
      startDate: startIso,
      endDate: endIso,
      isActive: publishMode === 'draft' ? false : true,
      bannerImage: bannerImage.trim(),
      themeColor: themeColor.trim() || '#0B4392',
      applicableProducts: storeWide ? [] : selectedIds,
    };

    setSaving(true);
    try {
      let savedOffer: Offer;
      if (isEdit && offerId) {
        const res = await apiClient.put<{ offer: Offer }>(`/admin/offers/${offerId}`, payload);
        savedOffer = res.data.offer;
      } else {
        const res = await apiClient.post<{ offer: Offer }>('/admin/offers', payload);
        savedOffer = res.data.offer;
      }
      setDirty(false);
      setToast({
        text: isEdit ? 'Offer updated successfully.' : 'Offer created successfully.',
        viewSlug: savedOffer.isActive ? savedOffer.slug : undefined,
      });
      setTimeout(() => {
        router.push('/admin/offers');
      }, 900);
    } catch (error) {
      setErr(formatApiError(error, 'Failed to save offer'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClick = (publishMode: 'draft' | 'publish') => {
    if (
      isEdit &&
      wasInitiallyLive &&
      originalLiveDiscount !== null &&
      Number(discountPercentage) !== originalLiveDiscount
    ) {
      setDiscountConfirmModal({ publishMode });
      return;
    }
    performSave(publishMode);
  };

  const handleCancel = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) {
      return;
    }
    router.push('/admin/offers');
  };

  if (loading) {
    return <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  return (
    <div className="space-y-6 pb-24">
      <div>
        <Link
          href="/admin/offers"
          onClick={(e) => {
            if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) {
              e.preventDefault();
            }
          }}
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Offers
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          {isEdit ? `Edit Offer: ${title}` : 'Create Promotional Offer'}
        </h1>
      </div>

      {wasInitiallyLive && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          This offer is live, changes apply to the store immediately (within 1 minute).
        </div>
      )}

      {toast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            {toast.text}
          </span>
          {toast.viewSlug && (
            <Link
              href={`/offers/${toast.viewSlug}`}
              target="_blank"
              className="text-xs font-bold text-[#0B4392] underline"
            >
              View on store
            </Link>
          )}
        </div>
      )}

      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* 1. BASICS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">1. Basics</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="offer-title" className="block text-xs font-semibold text-slate-700">
              Offer Name <span className="text-[#F45E0C]">*</span>
            </label>
            <input
              id="offer-title"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="e.g. Weekend Laptop Deal"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Customers see this name on the store ({title.length}/80)
            </p>
            {fieldErrors.title && (
              <p className="mt-1 text-xs font-semibold text-red-600">{fieldErrors.title}</p>
            )}
          </div>

          <div>
            <label htmlFor="offer-slug" className="block text-xs font-semibold text-slate-700">
              URL Slug
            </label>
            <input
              id="offer-slug"
              type="text"
              value={slug}
              onChange={(e) => {
                markDirty();
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
            />
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-slate-500">
                Preview: <strong className="text-[#0B4392]">/offers/{slug || '...'}</strong>
              </span>
              {slugStatus.checking ? (
                <span className="text-slate-400">Checking...</span>
              ) : slugStatus.available ? (
                <span className="font-semibold text-emerald-700">Available</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    markDirty();
                    setSlug(slugStatus.suggestion);
                  }}
                  className="font-semibold text-amber-700 underline"
                >
                  Taken — use {slugStatus.suggestion}?
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="offer-desc" className="block text-xs font-semibold text-slate-700">
              Description
            </label>
            <textarea
              id="offer-desc"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => {
                markDirty();
                setDescription(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-[#0B4392] focus:bg-white focus:outline-none"
            />
            <div className="mt-0.5 text-right text-[11px] text-slate-400">
              {description.length}/500
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Theme Color</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="color"
                value={themeColor}
                onChange={(e) => {
                  markDirty();
                  setThemeColor(e.target.value);
                }}
                className="h-9 w-12 cursor-pointer rounded border border-slate-200 p-0.5"
              />
              <input
                type="text"
                value={themeColor}
                onChange={(e) => {
                  markDirty();
                  setThemeColor(e.target.value);
                }}
                className="flex-1 rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Optional Banner Image
            </label>
            <div className="mt-1 flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-[#0B4392] hover:bg-blue-100">
                <UploadCloud className="h-4 w-4" />
                <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                <input
                  type="file"
                  className="hidden"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={handleBannerUpload}
                />
              </label>
              <input
                type="url"
                value={bannerImage}
                onChange={(e) => {
                  markDirty();
                  setBannerImage(e.target.value);
                }}
                placeholder="Or paste image URL"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. DISCOUNT */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">2. Discount</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-28">
            <label htmlFor="offer-disc" className="block text-xs font-semibold text-slate-700">
              Percentage (%)
            </label>
            <input
              id="offer-disc"
              type="number"
              min={1}
              max={95}
              value={discountPercentage}
              onChange={(e) => {
                markDirty();
                setDiscountPercentage(Number(e.target.value));
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-base font-extrabold text-[#F45E0C]"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <input
              type="range"
              min={1}
              max={95}
              value={discountPercentage}
              onChange={(e) => {
                markDirty();
                setDiscountPercentage(Number(e.target.value));
              }}
              className="w-full accent-[#F45E0C]"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_DISCOUNTS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    markDirty();
                    setDiscountPercentage(pct);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    discountPercentage === pct
                      ? 'bg-[#F45E0C] text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>
        {discountPercentage > 50 && (
          <div className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            High discount warning: {discountPercentage}% exceeds 50%. Verify margins before publishing.
          </div>
        )}
      </section>

      {/* 3. SCHEDULE */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">3. Schedule (Pakistan Time)</h2>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold capitalize text-[#0B4392]">
            Status: {liveComputedStatus === 'live' ? 'Live immediately' : `This offer will be ${liveComputedStatus}`}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="offer-start" className="block text-xs font-semibold text-slate-700">
              Start Date &amp; Time
            </label>
            <input
              id="offer-start"
              type="datetime-local"
              value={startPkt}
              onChange={(e) => {
                markDirty();
                setStartPkt(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="offer-end" className="block text-xs font-semibold text-slate-700">
              End Date &amp; Time
            </label>
            <input
              id="offer-end"
              type="datetime-local"
              value={endPkt}
              onChange={(e) => {
                markDirty();
                setEndPkt(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => applyDatePreset('start_now')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold hover:bg-slate-100"
          >
            Start now
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('1d')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold hover:bg-slate-100"
          >
            Ends in 1 day
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('3d')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold hover:bg-slate-100"
          >
            3 days
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('7d')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold hover:bg-slate-100"
          >
            7 days
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('eom')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold hover:bg-slate-100"
          >
            End of month
          </button>
        </div>

        {fieldErrors.schedule && (
          <p className="text-xs font-semibold text-red-600">{fieldErrors.schedule}</p>
        )}
        {endInPast && (
          <div className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            End date is in the past — this offer will immediately show as Ended.
          </div>
        )}
      </section>

      {/* 4. PRODUCTS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">4. Applicable Products</h2>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                markDirty();
                setStoreWide(true);
              }}
              className={`rounded-lg px-3 py-1.5 ${
                storeWide ? 'bg-[#0B4392] text-white' : 'text-slate-600'
              }`}
            >
              All products (store-wide)
            </button>
            <button
              type="button"
              onClick={() => {
                markDirty();
                setStoreWide(false);
              }}
              className={`rounded-lg px-3 py-1.5 ${
                !storeWide ? 'bg-[#0B4392] text-white' : 'text-slate-600'
              }`}
            >
              Selected products ({selectedIds.length})
            </button>
          </div>
        </div>

        {fieldErrors.products && (
          <p className="text-xs font-semibold text-red-600">{fieldErrors.products}</p>
        )}

        {storeWide ? (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            Applies to every active product on Computer Channel (unless a product already has a higher discount or live Mega Sale).
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
            <div className="space-y-3 min-w-0">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search products..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={filterCategory}
                  onChange={(e) => {
                    setFilterCategory(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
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
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Brands</option>
                  {brandOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Min Rs."
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setPage(1);
                  }}
                  className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="Max Rs."
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setPage(1);
                  }}
                  className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyNotInOtherOffer}
                    onChange={(e) => {
                      setOnlyNotInOtherOffer(e.target.checked);
                      setPage(1);
                    }}
                    className="h-3.5 w-3.5 accent-[#0B4392]"
                  />
                  Only not in another active/scheduled offer
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllMatching}
                    className="rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-[#0B4392] hover:bg-blue-100"
                  >
                    Select all matching ({filteredProducts.length})
                  </button>
                  <select
                    value={shortcutCat}
                    onChange={(e) => setShortcutCat(e.target.value)}
                    className="rounded border border-slate-200 px-2 py-1"
                  >
                    <option value="">Add all in category...</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addAllInCategory}
                    className="rounded-lg bg-[#F45E0C] px-2.5 py-1 font-semibold text-white"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Conflict Summary Line */}
              {selectedIds.length > 0 && (
                <div className="rounded-xl border border-blue-100 bg-[#F5F7FF] px-3.5 py-2 text-xs font-semibold text-[#0B1220]">
                  <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-[#F45E0C]" />
                  {previewSummary.willGetOffer} product(s) will get this offer,{' '}
                  {previewSummary.beatenCount} are already discounted higher.
                </div>
              )}

              {/* Product Table */}
              <div className="rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                      <th className="px-3 py-2.5">Pick</th>
                      <th className="px-3 py-2.5">Product</th>
                      <th className="px-3 py-2.5">Base Price</th>
                      <th className="px-3 py-2.5">With Offer</th>
                      <th className="px-3 py-2.5">Conflicts / Warnings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedProducts.map((p) => {
                      const checked = selectedIds.includes(p._id);
                      const prevInfo = previewMap[p._id];
                      const offerPrice =
                        prevInfo?.priceWithOffer ??
                        Math.round(p.price * (1 - discountPercentage / 100));
                      const saving = prevInfo?.saving ?? p.price - offerPrice;
                      const belowCost =
                        checked && p.costPrice !== undefined && p.costPrice > 0 && offerPrice < p.costPrice;

                      return (
                        <tr key={p._id} className={checked ? 'bg-blue-50/40' : ''}>
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleProduct(p._id)}
                              className="h-4 w-4 accent-[#0B4392]"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-900">{p.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {p.category} • {p.brand}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-medium">
                            Rs. {p.price.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-[#0B4392]">
                              Rs. {offerPrice.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-emerald-700">
                              Save Rs. {saving.toLocaleString()}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 space-y-1">
                            {belowCost && (
                              <span className="block rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                Below cost price (Rs. {p.costPrice?.toLocaleString()})
                              </span>
                            )}
                            {(prevInfo?.conflicts || []).map((c, idx) => (
                              <span
                                key={idx}
                                className={`block rounded px-2 py-0.5 text-[10px] font-semibold ${
                                  c.wins
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {c.type === 'product_discount' && c.wins
                                  ? `Already has ${c.discount}% product discount, this offer will NOT lower the price`
                                  : c.type === 'sale'
                                    ? `In live Mega Sale "${c.title}" at ${c.discount}%`
                                    : `Also in offer "${c.title}" (${c.discount}%)`}
                              </span>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Page {page} of {totalPages}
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

            {/* Selected Items Side Panel */}
            <aside className="h-fit rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-slate-700">
                  Selected ({selectedProductsList.length})
                </h3>
                {selectedProductsList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      markDirty();
                      setSelectedIds([]);
                    }}
                    className="text-[11px] font-semibold text-red-600 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              {selectedProductsList.length === 0 ? (
                <p className="text-xs text-slate-400">No products selected yet.</p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {selectedProductsList.map((p) => (
                    <div
                      key={p._id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-slate-800">{p.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleProduct(p._id)}
                        aria-label={`Remove ${p.name}`}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>
        )}
      </section>

      {/* 5. PREVIEW */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">5. Storefront Preview</h2>
        <div className="grid gap-5 lg:grid-cols-3">
          <div
            className="rounded-2xl p-5 text-white shadow-sm"
            style={{
              background: `linear-gradient(135deg, #041229 0%, ${themeColor || '#0B4392'} 100%)`,
            }}
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">
              <Tag className="h-3 w-3" /> {discountPercentage}% OFF
            </span>
            <h3 className="mt-2.5 text-lg font-bold">{title || 'Offer Title'}</h3>
            <p className="mt-1 text-xs text-white/85 line-clamp-2">
              {description || 'Offer description appears here.'}
            </p>
          </div>

          {selectedProductsList.slice(0, 2).map((p) => {
            const finalP = Math.round(p.price * (1 - discountPercentage / 100));
            return (
              <div key={p._id} className="relative rounded-2xl border border-slate-200 p-4">
                <span className="absolute left-0 top-3 rounded-r bg-[#FFE4D6] px-2 py-0.5 text-[11px] font-bold text-[#F45E0C]">
                  -{discountPercentage}%
                </span>
                <div className="flex h-20 items-center justify-center rounded-lg bg-slate-50">
                  <Cpu className="h-8 w-8 text-slate-300" />
                </div>
                <div className="mt-2 text-xs font-bold text-slate-900 line-clamp-1">{p.name}</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-sm font-extrabold text-[#0B4392]">
                    Rs. {finalP.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-slate-400 line-through">
                    Rs. {p.price.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. STICKY FOOTER */}
      <div className="sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={handleCancel}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveClick('draft')}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Save as draft (inactive)
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveClick('publish')}
            className="rounded-xl bg-[#0B4392] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#093575] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save and schedule/publish'}
          </button>
        </div>
      </div>

      {/* Live Discount Change Confirmation Modal */}
      {discountConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Confirm Discount Change on Live Offer
            </h3>
            <p className="text-sm text-slate-600">
              You are changing the live discount from{' '}
              <strong className="text-slate-900">{originalLiveDiscount}%</strong> to{' '}
              <strong className="text-[#F45E0C]">{discountPercentage}%</strong>. Storefront prices
              will update immediately.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDiscountConfirmModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const mode = discountConfirmModal.publishMode;
                  setDiscountConfirmModal(null);
                  performSave(mode);
                }}
                className="rounded-xl bg-[#F45E0C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D94E04]"
              >
                Confirm &amp; Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
