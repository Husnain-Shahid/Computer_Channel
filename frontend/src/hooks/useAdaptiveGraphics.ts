'use client';

import { useEffect, useState, type RefObject } from 'react';

export interface AdaptiveGraphicsProfile {
  tier: 'low' | 'standard' | 'high';
  maxDpr: number;
  enableShadows: boolean;
  reducedMotion: boolean;
}

export function useAdaptiveGraphics(): AdaptiveGraphicsProfile {
  const [profile, setProfile] = useState<AdaptiveGraphicsProfile>({
    tier: 'standard',
    maxDpr: 1.5,
    enableShadows: true,
    reducedMotion: false,
  });

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 8;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8;

    const update = () => {
      const reduced = media.matches;
      if (reduced || cores <= 2 || mem <= 2) {
        setProfile({
          tier: 'low',
          maxDpr: 1,
          enableShadows: false,
          reducedMotion: reduced,
        });
      } else if (coarse || cores <= 4 || mem <= 4) {
        setProfile({
          tier: 'standard',
          maxDpr: 1.35,
          enableShadows: false,
          reducedMotion: false,
        });
      } else {
        setProfile({
          tier: 'high',
          maxDpr: 1.75,
          enableShadows: true,
          reducedMotion: false,
        });
      }
    };
    queueMicrotask(update);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return profile;
}

export function useViewportActive(ref: RefObject<Element | null>, rootMargin = '120px'): boolean {
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
      },
      { rootMargin }
    );
    observer.observe(el);

    const onVisibility = () => {
      setTabVisible(document.visibilityState === 'visible');
    };
    queueMicrotask(onVisibility);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ref, rootMargin]);

  return inView && tabVisible;
}
