'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { FolderTree, Link2, Pencil, Sparkles, Trash2, UploadCloud, X } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { resolveCategoryImage } from '@/lib/categoryImages';
import { compressImageForUpload } from '@/lib/imageCompression';
import type { Category } from '@/types';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadCategories = async () => {
    try {
      const res = await apiClient.get<{ categories: Category[] }>('/categories');
      setCategories(res.data.categories || []);
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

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

      const uploadResp = await fetch(uploadUrl, { method: 'POST', body });
      if (!uploadResp.ok) {
        const errJson = await uploadResp.json().catch(() => null);
        throw new Error(errJson?.error?.message || 'Cloudinary upload failed');
      }
      const data = await uploadResp.json();
      setImageUrl(data.secure_url);
      setMsg('Category image compressed and uploaded to Cloudinary.');
    } catch (error) {
      setErr(formatApiError(error, 'Failed to upload category image'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const payload = {
      name: name.trim(),
      description: description.trim(),
      imageUrl: imageUrl.trim(),
    };

    try {
      if (editingId) {
        await apiClient.put(`/admin/categories/${editingId}`, payload);
        setMsg('Category updated.');
        setEditingId(null);
      } else {
        await apiClient.post('/admin/categories', payload);
        setMsg('Category created.');
      }
      setName('');
      setDescription('');
      setImageUrl('');
      await loadCategories();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  const handleDelete = async (id: string) => {
    setErr('');
    setMsg('');
    try {
      await apiClient.delete(`/admin/categories/${id}`);
      setMsg('Category deleted.');
      await loadCategories();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Product Categories</h1>
        <p className="mt-1 text-sm text-slate-500">
          Add category names and pictures (displayed on the storefront category strip).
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

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            {editingId ? 'Edit Category' : 'New Category'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Laptops, Graphics Cards"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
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

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">
                  <UploadCloud className="h-4 w-4" />
                  <span>{uploading ? 'Uploading...' : 'Upload to Cloudinary'}</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    disabled={uploading}
                    onChange={handleImageUpload}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    const picked = resolveCategoryImage(name || 'Hardware');
                    setImageUrl(picked);
                    setMsg('Auto-selected creative category photo URL.');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-[#F45E0C] hover:bg-orange-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Auto-Pick Photo
                </button>
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Link2 className="h-3 w-3" />
                  Or Paste Image URL from Internet
                </label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Leave blank to automatically use a creative category photo on the storefront.
                </p>
              </div>

              {imageUrl && (
                <div className="relative inline-block rounded-lg border border-slate-200 bg-white p-1.5">
                  <img
                    src={imageUrl}
                    alt="Category preview"
                    className="h-16 w-24 rounded object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="absolute -top-2 -right-2 rounded-full bg-red-600 p-0.5 text-white"
                    aria-label="Remove category image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={uploading}
                className="flex-1 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {editingId ? 'Save Changes' : 'Create Category'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setName('');
                    setDescription('');
                    setImageUrl('');
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Categories ({categories.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2.5">Picture</th>
                  <th className="py-2.5">Name</th>
                  <th className="py-2.5">Slug</th>
                  <th className="py-2.5">Description</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c._id} className="border-b border-slate-100">
                    <td className="py-3">
                      {c.imageUrl ? (
                        <img
                          src={c.imageUrl}
                          alt={c.name}
                          className="h-10 w-10 rounded-lg border border-slate-200 object-contain bg-slate-50 p-0.5"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                          <FolderTree className="h-4 w-4" />
                        </span>
                      )}
                    </td>
                    <td className="py-3 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-3 text-xs font-mono text-slate-500">{c.slug}</td>
                    <td className="py-3 text-slate-600">{c.description || '—'}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(c._id);
                            setName(c.name);
                            setDescription(c.description || '');
                            setImageUrl(c.imageUrl || '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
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
    </div>
  );
}
