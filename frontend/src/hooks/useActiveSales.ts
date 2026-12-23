'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/apiClient';
import { getCached, isCacheFresh, setCached } from '@/lib/quickCache';
import type { ActiveSalesResponse } from '@/types';

const CACHE_KEY = 'sales:active';
let inFlightPromise: Promise<ActiveSalesResponse> | null = null;

export async function fetchActiveSalesShared(force = false): Promise<ActiveSalesResponse> {
  if (!force && isCacheFresh(CACHE_KEY, 30_000)) {
    const cached = getCached<ActiveSalesResponse>(CACHE_KEY);
    if (cached) return cached;
  }

  if (inFlightPromise && !force) {
    return inFlightPromise;
  }

  inFlightPromise = apiClient
    .get<ActiveSalesResponse>('/sales/active')
    .then((res) => {
      const payload = res.data;
      setCached(CACHE_KEY, payload);
      return payload;
    })
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

export function useActiveSales() {
  const [data, setData] = useState<ActiveSalesResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async (force = true) => {
    try {
      const next = await fetchActiveSalesShared(force);
      setData(next);
      if (force && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('cc-sales-updated', { detail: next }));
      }
      return next;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const cached = getCached<ActiveSalesResponse>(CACHE_KEY);
    if (cached) {
      Promise.resolve().then(() => {
        if (!active) return;
        setData(cached);
        setLoading(false);
      });
    }

    fetchActiveSalesShared(false)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<ActiveSalesResponse>).detail;
      if (detail && active) setData(detail);
    };

    window.addEventListener('cc-sales-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('cc-sales-updated', onUpdated);
    };
  }, []);

  const primaryLive = data?.live?.[0] || null;

  return {
    data,
    liveSales: data?.live || [],
    primaryLive,
    upcomingSale: data?.upcoming || null,
    serverNow: data?.serverNow || '',
    loading,
    refetch,
  };
}
