'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, UploadCloud, X } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { compressImageForUpload } from '@/lib/imageCompression';
import {
  COLOR_OPTIONS,
  HARDWARE_SPEC_GROUPS,
  STRUCTURED_SPEC_KEYS,
  getSpecFieldKeysForCategory,
  normalizeSpecToken,
} from '@/lib/hardwareSpecs';
import type { Category, Product, ProductImage } from '@/types';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface SpecRow {
  key: string;
  value: string;
}

const STRUCTURED_OPTIONS_MAP: Record<string, string[]> = {
  Color: COLOR_OPTIONS,
  ...Object.fromEntries(HARDWARE_SPEC_GROUPS.map((g) => [g.key, g.options])),
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState('0');
  const [stock, setStock] = useState('10');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [description, setDescription] = useState('');
  const [channel,setChannel]=useState('pos');
  const [isActive, setIsActive] = useState(true);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [structuredSpecs, setStructuredSpecs] = useState<Record<string, string>>({});
  const [customSpecRows, setCustomSpecRows] = useState<SpecRow[]>([{ key: '', value: '' }]);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = async () => {
    try {
      const [pRes, cRes] = await Promise.all([
        apiClient.get<{ products: Product[] }>('/admin/products'),
        apiClient.get<{ categories: Category[] }>('/categories'),
      ]);
      setProducts(pRes.data.products || []);
      setCategories(cRes.data.categories || []);
    } catch (error) {
      setErr(formatApiError(error, 'Failed to load products'));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const activeCategorySpecKeys = useMemo(
    () => getSpecFieldKeysForCategory(category),
    [category]
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setBrand('');
    setCategory('');
    setPrice('');
    setDiscount('0');
    setChannel('pos');
    setStock('10');
    setLowStockThreshold('5');
    setDescription('');
    setIsActive(true);
    setImages([]);
    setStructuredSpecs({});
    setCustomSpecRows([{ key: '', value: '' }]);
  };

  const handleEdit = (p: Product) => {
    setEditingId(p._id);
    setName(p.name);
    setBrand(p.brand);
    setCategory(p.category);
    setPrice(String(p.price));
    setDiscount(String(p.discount || 0));
    setStock(String(p.stock));
    setLowStockThreshold(String(p.lowStockThreshold ?? 5));
    setDescription(p.description || '');
    setIsActive(p.isActive !== false);
    setImages(p.images || []);

    const nextStructured: Record<string, string> = {};
    const nextCustom: SpecRow[] = [];

    for (const [k, v] of Object.entries(p.specs || {})) {
      const normKey = normalizeSpecToken(k);
      if (STRUCTURED_SPEC_KEYS.has(normKey)) {
        const canonicalKey =
          Object.keys(STRUCTURED_OPTIONS_MAP).find(
            (ck) => normalizeSpecToken(ck) === normKey
          ) || k;
        nextStructured[canonicalKey] = String(v);
      } else {
        nextCustom.push({ key: k, value: String(v) });
      }
    }

    setStructuredSpecs(nextStructured);
    setCustomSpecRows(nextCustom.length > 0 ? nextCustom : [{ key: '', value: '' }]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setMsg('');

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
      const compressedFile = await compressImageForUpload(file);
      const signRes = await apiClient.post<{
        signature: string;
        timestamp: number;
        apiKey: string;
        folder: string;
        uploadUrl: string;
      }>('/admin/uploads/sign', {
        fileType: compressedFile.type,
        fileSize: compressedFile.size,
      });

      const { signature, timestamp, apiKey, folder, uploadUrl } = signRes.data;
      const body = new FormData();
      body.append('file', compressedFile);
      body.append('api_key', apiKey);
      body.append('timestamp', String(timestamp));
      body.append('signature', signature);
      body.append('folder', folder);
      body.append('allowed_formats', 'jpg,jpeg,png,webp');

      const uploadResp = await fetch(uploadUrl, { method: 'POST', body });
      if (!uploadResp.ok) {
        const errJson = await uploadResp.json().catch(() => null);
        throw new Error(
          errJson?.error?.message ||
            `Cloudinary rejected upload (${uploadResp.status}). Check Cloudinary keys in backend/.env.`
        );
      }
      const data = await uploadResp.json();
      setImages((prev) => [
        ...prev,
        { url: data.secure_url, publicId: data.public_id, isPrimary: prev.length === 0 },
      ]);
      const origKb = Math.round(file.size / 1024);
      const compKb = Math.round(compressedFile.size / 1024);
      setMsg(
        compressedFile.size < file.size
          ? `Image compressed (${origKb} KB → ${compKb} KB) and uploaded to Cloudinary.`
          : `Image uploaded to Cloudinary (${compKb} KB).`
      );
    } catch (error) {
      setErr(formatApiError(error, 'Signed image upload failed'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    setSaving(true);

    const specs: Record<string, string> = {};
    for (const [k, v] of Object.entries(structuredSpecs)) {
      if (v && v.trim()) specs[k] = v.trim();
    }
    for (const row of customSpecRows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) specs[k] = v;
    }

    const normalizedImages = images.map((img, idx) => ({
      url: img.url,
      ...(img.publicId ? { publicId: img.publicId } : {}),
      isPrimary: img.isPrimary ?? idx === 0,
    }));

    const payload = {
      name: name.trim(),
      brand: brand.trim(),
      category: category.trim() || categories[0]?.name || 'General',
      price: Number(price),
      discount: Number(discount || 0),
      stock: Number(stock),
      lowStockThreshold: Number(lowStockThreshold === '' ? 5 : lowStockThreshold),
      description: description.trim(),
      isActive,
      images: normalizedImages,
      specs,
    };

    try {
      if (editingId) {
        await apiClient.put(`/admin/products/${editingId}`, payload);
        setMsg('Product updated successfully.');
      } else {
        await apiClient.post('/admin/products', {...payload,channel});
        setMsg('Product created successfully.');
      }
      resetForm();
      await loadData();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setErr(formatApiError(error, 'Failed to save product'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if(!window.confirm('Archive this product on all sales channels?'))return;
    setErr('');
    setMsg('');
    try {
      await apiClient.delete(`/admin/products/${id}`);
      if (editingId === id) resetForm();
      setMsg('Product archived. Reactivate it by editing the product.');
      await loadData();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat = !filterCat || p.category.toLowerCase() === filterCat.toLowerCase();
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [products, filterCat, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Products &amp; Hardware Specs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Select a category to fill in structured RAM, DDR Type, Processor, Generation, Drive Size,
          NVMe/HDD Type, Screen Size, and GPU specs.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingId ? 'Edit Product' : 'Add New Product'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Cancel editing
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Product Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dell XPS 15 / RTX 4070"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Brand</label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Dell, HP, Lenovo, MSI, ASUS"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Category</label>
              <input
                type="text"
                required
                list="admin-cat-list"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Laptops, Desktop PCs, RAM, Storage"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <datalist id="admin-cat-list">
                {categories.map((c) => (
                  <option key={c._id} value={c.name} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Price (Rs.)</label>
              <input
                type="number"
                required
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Discount (%)</label>
              <input
                type="number"
                min={0}
                max={95}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Stock Qty {editingId && '(use inventory to adjust)'}</label>
              <input
                type="number"
                required
                min={0}
                readOnly={!!editingId}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Low-Stock Threshold</label>
              <input
                type="number"
                min={0}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* 3-Column Category-Aware Hardware Spec Selectors */}
          <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-[#0B4392]">
                {category ? `${category} Specifications` : 'Hardware Specifications (3-Column Quick Select)'}
              </span>
              <span className="text-[11px] text-slate-500">
                Powers storefront sidebar filters &amp; future Build Your PC
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {activeCategorySpecKeys.map((specKey) => {
                const options = STRUCTURED_OPTIONS_MAP[specKey] || [];
                const currentVal = structuredSpecs[specKey] || '';
                const listId = `spec-opt-${specKey.replace(/\s+/g, '-').toLowerCase()}`;

                return (
                  <div key={specKey}>
                    <label className="block text-xs font-semibold text-slate-700">
                      {specKey}
                    </label>
                    <input
                      type="text"
                      list={listId}
                      value={currentVal}
                      onChange={(e) =>
                        setStructuredSpecs((prev) => ({ ...prev, [specKey]: e.target.value }))
                      }
                      placeholder={`Select or type ${specKey}`}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                    />
                    <datalist id={listId}>
                      {options.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>
                );
              })}
            </div>

            {/* Extra Custom Specs */}
            <div className="border-t border-blue-100 pt-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  Additional Custom Specs (e.g. Socket, Wattage, Refresh Rate)
                </span>
                <button
                  type="button"
                  onClick={() => setCustomSpecRows((prev) => [...prev, { key: '', value: '' }])}
                  className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 border border-slate-200 hover:bg-blue-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Custom
                </button>
              </div>
              <div className="space-y-2">
                {customSpecRows.map((row, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Key (e.g. Socket)"
                      value={row.key}
                      onChange={(e) =>
                        setCustomSpecRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r))
                        )
                      }
                      className="w-1/3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Value (e.g. AM5)"
                      value={row.value}
                      onChange={(e) =>
                        setCustomSpecRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                        )
                      }
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    />
                    {customSpecRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomSpecRows((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 text-slate-400 hover:text-red-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Signed Cloudinary Upload */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-700">
              <span className="inline-flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">
                <UploadCloud className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Upload Image (Signed Cloudinary)'}
              </span>
              <span className="text-xs text-slate-500">JPG, PNG, WEBP up to 5 MB</span>
              <input
                type="file"
                className="hidden"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={handleImageUpload}
              />
            </label>

            {images.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-3">
                {images.map((img, i) => (
                  <div
                    key={i}
                    className="relative rounded-lg border border-slate-200 bg-white p-1.5"
                  >
                    <img
                      src={img.url}
                      alt="Product"
                      className="h-16 w-16 rounded object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute -top-2 -right-2 rounded-full bg-red-600 p-0.5 text-white"
                      aria-label="Remove image"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300"
              />
              Active on selected channels
            </label>
            {editingId ? <a href="/admin/pos?view=configure" className="text-blue-700">Manage channels and costs</a> :
            <label>Sales channel <select className="rounded border p-2" value={channel} onChange={e=>setChannel(e.target.value)}>
            <option value="pos">POS only</option><option value="online">Online only</option><option value="shared">Both · shared stock</option>
            </select></label>}

            <button
              type="submit"
              disabled={saving || uploading}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>

      {/* Product Inventory Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">
            Catalog ({filteredProducts.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c._id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5">Product</th>
                <th className="py-2.5">Category</th>
                <th className="py-2.5">Price</th>
                <th className="py-2.5">Stock</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => (
                <tr key={p._id} className="border-b border-slate-100">
                  <td className="py-3">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">{p.brand}</div>
                  </td>
                  <td className="py-3 text-slate-700">{p.category}</td>
                  <td className="py-3 font-medium">
                    Rs. {(p.price ?? 0).toLocaleString()}
                    {p.discount > 0 && (
                      <span className="ml-1.5 rounded bg-orange-100 px-1.5 py-0.5 text-[11px] font-semibold text-[#F45E0C]">
                        -{p.discount}%
                      </span>
                    )}
                  </td>
                  <td className="py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        p.stock === 0
                          ? 'bg-red-100 text-red-700'
                          : p.stock <= (p.lowStockThreshold ?? 5)
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {p.stock}
                    </span>
                  </td>
                  <td className="py-3 text-xs">
                    {p.isActive !== false ? (
                      <span className="text-emerald-700 font-medium">Active</span>
                    ) : (
                      <span className="text-slate-400">Hidden</span>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p._id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Archive
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
