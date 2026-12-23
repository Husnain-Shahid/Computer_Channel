'use client';

import { useEffect, useRef, useState } from 'react';

interface CountdownProps {
  targetDate: string;
  serverNow?: string;
  onComplete?: () => void;
  compact?: boolean;
  dark?: boolean;
}

function splitRemaining(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { totalSec, days, hours, minutes, seconds };
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

export function Countdown({
  targetDate,
  serverNow,
  onComplete,
  compact = false,
  dark = true,
}: CountdownProps) {
  const offsetRef = useRef(0);
  const completedRef = useRef(false);

  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (!serverNow) return 0;
    const t = new Date(targetDate).getTime();
    const s = new Date(serverNow).getTime();
    return Number.isNaN(t) || Number.isNaN(s) ? 0 : Math.max(0, t - s);
  });

  useEffect(() => {
    let active = true;
    const targetMs = new Date(targetDate).getTime();
    if (serverNow) {
      const srv = new Date(serverNow).getTime();
      if (!Number.isNaN(srv)) {
        offsetRef.current = srv - Date.now();
      }
    }
    completedRef.current = false;

    const getMs = () => {
      if (Number.isNaN(targetMs)) return 0;
      return Math.max(0, targetMs - (Date.now() + offsetRef.current));
    };

    Promise.resolve().then(() => {
      if (active) setRemainingMs(getMs());
    });

    const timer = setInterval(() => {
      const next = getMs();
      if (active) setRemainingMs(next);
      if (next <= 0 && !completedRef.current) {
        completedRef.current = true;
        clearInterval(timer);
        if (onComplete) onComplete();
      }
    }, 1000);

    return () => {
      active = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetDate, serverNow]);

  const { days, hours, minutes, seconds } = splitRemaining(remainingMs);

  if (compact) {
    const totalHours = days * 24 + hours;
    return (
      <span className="font-mono font-bold tabular-nums">
        {pad2(totalHours)}:{pad2(minutes)}:{pad2(seconds)}
      </span>
    );
  }

  const boxes = [
    ...(days > 0 ? [{ label: 'D', value: pad2(days) }] : []),
    { label: 'H', value: pad2(hours) },
    { label: 'M', value: pad2(minutes) },
    { label: 'S', value: pad2(seconds) },
  ];

  return (
    <div className="inline-flex items-center gap-1 sm:gap-1.5" aria-label="Sale countdown">
      {boxes.map((b, idx) => (
        <div key={b.label} className="flex items-center gap-1 sm:gap-1.5">
          <div
            className={`flex min-w-[2.05rem] flex-col items-center rounded-lg px-1.5 py-1 text-center shadow-2xs sm:min-w-[2.5rem] sm:px-2 ${
              dark
                ? 'border border-white/25 bg-white/15 text-white backdrop-blur-md'
                : 'border border-slate-200 bg-white text-slate-900'
            }`}
          >
            <span className="font-mono text-sm sm:text-base font-extrabold leading-none tabular-nums">
              {b.value}
            </span>
            <span
              className={`mt-0.5 text-[9px] font-bold uppercase ${
                dark ? 'text-white/75' : 'text-slate-400'
              }`}
            >
              {b.label}
            </span>
          </div>
          {idx < boxes.length - 1 && (
            <span className={`font-bold ${dark ? 'text-white/70' : 'text-slate-400'}`}>:</span>
          )}
        </div>
      ))}
    </div>
  );
}
