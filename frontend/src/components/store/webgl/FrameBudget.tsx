'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { nextQuality } from '@/lib/frameBudget';

export function FrameBudget({ maxDpr }: { maxDpr: number }) {
  const sample = useRef({ elapsed: 0, frames: 0, streak: 0 });
  useFrame((state, delta) => {
    const stats = sample.current;
    if (delta > 0.5 || state.frameloop !== 'always' || document.hidden) {
      stats.frames = stats.elapsed = stats.streak = 0;
      return;
    }
    stats.frames++;
    stats.elapsed += delta;
    if (stats.elapsed < 1) return;
    const cap = Math.min(maxDpr, Math.max(1, window.devicePixelRatio || 1));
    const next = nextQuality(stats.frames / stats.elapsed, stats.streak, state.viewport.dpr, cap);
    stats.streak = next.streak;
    stats.frames = stats.elapsed = 0;
    if (Math.abs(next.dpr - state.viewport.dpr) > 0.01) state.setDpr(next.dpr);
  });
  return null;
}
