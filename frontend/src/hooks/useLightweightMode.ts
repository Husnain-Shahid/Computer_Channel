'use client';

import { useSyncExternalStore } from 'react';

const reduced = '(prefers-reduced-motion: reduce)';
function subscribe(notify: () => void) {
  const media = window.matchMedia(reduced);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

function lightweight() {
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return window.matchMedia(reduced).matches || !!device.connection?.saveData ||
    (device.deviceMemory ?? 8) <= 2 || (device.hardwareConcurrency || 8) <= 2 ||
    typeof WebGL2RenderingContext === 'undefined';
}

export function useLightweightMode() {
  return useSyncExternalStore(subscribe, lightweight, () => true);
}
