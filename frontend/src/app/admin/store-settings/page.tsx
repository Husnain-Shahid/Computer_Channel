'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { MapPin } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { StoreInfo } from '@/types';

export default function AdminStoreSettingsPage() {
  const [storeName, setStoreName] = useState('Computer Channel');
  const [address, setAddress] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [phone, setPhone] = useState('');
  const [phonesText, setPhonesText] = useState('');
  const [lat, setLat] = useState('31.5159');
  const [lng, setLng] = useState('74.3435');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    apiClient
      .get<{ storeInfo: StoreInfo }>('/store-info')
      .then((res) => {
        const info = res.data.storeInfo;
        setStoreName(info.storeName || 'Computer Channel');
        setAddress(info.address || '');
        setOpeningHours(info.openingHours || '');
        setPhone(info.phone || '');
        setPhonesText((info.phones || [info.phone]).filter(Boolean).join(', '));
        setLat(String(info.googleMapsCoordinates?.lat ?? 31.5159));
        setLng(String(info.googleMapsCoordinates?.lng ?? 74.3435));
      })
      .catch((error) => setErr(formatApiError(error)));
  }, []);

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const phones = phonesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await apiClient.put('/admin/store-info', {
        storeName: storeName.trim(),
        address: address.trim(),
        openingHours: openingHours.trim(),
        phone: phone.trim(),
        phones: phones.length > 0 ? phones : [phone.trim()],
        googleMapsCoordinates: {
          lat: Number(lat),
          lng: Number(lng),
        },
      });
      setMsg('Store location & contact settings saved.');
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Store Location &amp; Contact Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Update physical store address, opening hours, contact numbers, and Google Maps coordinates.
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

      <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <MapPin className="h-5 w-5 text-[#F45E0C]" />
          <h2 className="text-base font-semibold text-slate-900">Store Information</h2>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Store Name</label>
            <input
              type="text"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Physical Address</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Opening Hours</label>
            <input
              type="text"
              required
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Primary Phone</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                All Phones (comma-separated)
              </label>
              <input
                type="text"
                value={phonesText}
                onChange={(e) => setPhonesText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Latitude</label>
              <input
                type="number"
                step="any"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Longitude</label>
              <input
                type="number"
                step="any"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#EFF4FF] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Save Store Settings
          </button>
        </form>
      </div>
    </div>
  );
}
