// Require consecutive slow or fast windows so isolated stalls don't change quality.
export function nextQuality(fps: number, streak: number, dpr: number, max: number) {
  const count = fps < 44 ? Math.min(streak, 0) - 1 : fps > 56 ? Math.max(streak, 0) + 1 : 0;
  if (count <= -2) return { streak: 0, dpr: Math.max(0.8, dpr - 0.2) };
  if (count >= 4) return { streak: 0, dpr: Math.min(max, dpr + 0.1) };
  return { streak: count, dpr };
}
