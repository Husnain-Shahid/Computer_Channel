'use client';

import { useEffect, useRef, useState } from 'react';
import { Clock, Cpu, ExternalLink, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { StoreNavbar } from '@/components/store/StoreNavbar';
import { StoreFooter } from '@/components/store/StoreFooter';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { StoreInfo } from '@/types';

const MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

function hasUsableMapsKey(key: string): boolean {
  return Boolean(key.trim() && !key.includes('your_google_maps_api_key'));
}

declare global {
  interface Window {
    gm_authFailure?: () => void;
    google?: {
      maps: {
        Map: new (el: HTMLElement, opts: unknown) => unknown;
        Marker: new (opts: unknown) => unknown;
      };
    };
  }
}

export default function LocationPage() {
  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null);
  const [error, setError] = useState('');
  const [mapStatus, setMapStatus] = useState<'idle' | 'no-key' | 'ready' | 'auth-error' | 'load-error'>('idle');
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiClient
      .get<{ storeInfo: StoreInfo }>('/store-info')
      .then((res) => setStoreInfo(res.data.storeInfo))
      .catch((err) => setError(formatApiError(err, 'Failed to load store location')));
  }, []);

  useEffect(() => {
    if (!storeInfo?.googleMapsCoordinates) return;
    if (!hasUsableMapsKey(MAPS_API_KEY)) {
      queueMicrotask(() => setMapStatus('no-key'));
      return;
    }

    let cancelled = false;
    window.gm_authFailure = () => {
      if (!cancelled) setMapStatus('auth-error');
    };

    function initMap() {
      if (cancelled || !mapContainerRef.current || !window.google?.maps || !storeInfo) return;
      const { lat, lng } = storeInfo.googleMapsCoordinates;
      const map = new window.google.maps.Map(mapContainerRef.current, {
        center: { lat, lng },
        zoom: 15,
      });
      new window.google.maps.Marker({
        position: { lat, lng },
        map,
        title: storeInfo.storeName,
      });
      setMapStatus('ready');
    }

    if (window.google?.maps) {
      initMap();
      return () => {
        cancelled = true;
      };
    }

    const existing = document.getElementById('google-maps-sdk');
    if (existing) {
      existing.addEventListener('load', initMap);
      return () => {
        cancelled = true;
        existing.removeEventListener('load', initMap);
      };
    }

    const script = document.createElement('script');
    script.id = 'google-maps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_API_KEY)}`;
    script.async = true;
    script.defer = true;
    script.onload = initMap;
    script.onerror = () => {
      if (!cancelled) setMapStatus('load-error');
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [storeInfo]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <StoreNavbar />

      <section className="relative overflow-hidden bg-[#041229] py-12 text-white">
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-8">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F45E0C]">
            <MapPin className="h-3.5 w-3.5" />
            Physical Storefront &amp; Contact
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Visit &amp; Contact Computer Channel
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
            Inspect laptops and custom hardware in person, verify stock with our specialists, or reach us directly during store hours.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-10 sm:px-8 space-y-8">
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!storeInfo ? (
          <div className="h-72 animate-pulse rounded-3xl bg-slate-100" />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
            <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-slate-50/70 p-7 space-y-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B4392] to-[#1D4ED8] text-white">
                    <Cpu className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#0B1220]">
                      {storeInfo.storeName}
                    </h2>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                      Smart Computer Store
                    </p>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-200/80 pt-4 text-sm text-slate-700">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F45E0C]" />
                    <span>{storeInfo.address}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Clock className="h-4 w-4 shrink-0 text-[#F45E0C]" />
                    <span>{storeInfo.openingHours}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 shrink-0 text-[#F45E0C]" />
                    <span className="font-mono font-semibold text-[#0B1220]">
                      {(storeInfo.phones || [storeInfo.phone]).join(' • ')}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2 font-bold text-[#0B1220]">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    In-Store Pickup &amp; Inspection
                  </div>
                  <p className="mt-1 leading-relaxed">
                    Order online and select &ldquo;Pickup from store&rdquo; at checkout, or walk in during opening hours to test configurations live.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4">
                <span className="font-mono text-xs text-slate-400">
                  GPS: {storeInfo.googleMapsCoordinates.lat}, {storeInfo.googleMapsCoordinates.lng}
                </span>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${storeInfo.googleMapsCoordinates.lat},${storeInfo.googleMapsCoordinates.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#F45E0C] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#D94E04]"
                >
                  Get Directions
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
              {mapStatus === 'no-key' && (
                <div className="mb-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800">
                  Set <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in <code>frontend/.env.local</code>{' '}
                  (restricted by HTTP referrer to your domain/localhost) to render the interactive map.
                </div>
              )}
              {mapStatus === 'auth-error' && (
                <div className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                  Google Maps API rejected the key for this origin. Check HTTP referrer restrictions.
                </div>
              )}
              {mapStatus === 'load-error' && (
                <div className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                  Unable to load Google Maps JavaScript SDK.
                </div>
              )}
              <div
                ref={mapContainerRef}
                className="h-96 w-full rounded-2xl border border-slate-200 bg-slate-100"
              />
            </div>
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
