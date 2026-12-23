'use client';

import { useEffect } from 'react';
import { useReportWebVitals } from 'next/web-vitals';

let remaining = 10;
export function reportMetric(name: string, value = 1) {
  if (process.env.NODE_ENV !== 'production' || remaining <= 0) return;
  const path = location.pathname;
  const page = path === '/' ? 'home' : path === '/products' ? 'catalog' :
    path.startsWith('/products/') ? 'product' : 'other';
  remaining--;
  void fetch('/store-metrics', {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    body: JSON.stringify({ name, value, page }),
  }).catch(() => {});
}

const measure: Parameters<typeof useReportWebVitals>[0] = ({ name, value }) => reportMetric(name, value);

export function StoreMetrics() {
  useReportWebVitals(measure);
  useEffect(() => {
    const error = () => reportMetric('client-error');
    const rejection = () => reportMetric('unhandled-rejection');
    window.addEventListener('error', error);
    window.addEventListener('unhandledrejection', rejection);
    return () => {
      window.removeEventListener('error', error);
      window.removeEventListener('unhandledrejection', rejection);
    };
  }, []);
  return null;
}
