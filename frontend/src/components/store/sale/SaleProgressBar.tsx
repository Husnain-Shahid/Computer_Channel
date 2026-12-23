'use client';

interface SaleProgressBarProps {
  soldPercent: number | null;
  remaining: number | null;
  themeColor?: string;
}

export function SaleProgressBar({
  soldPercent,
  remaining,
  themeColor = '#ff6a00',
}: SaleProgressBarProps) {
  if (soldPercent === null || remaining === null) {
    return null;
  }

  const clamped = Math.min(100, Math.max(0, soldPercent));
  const urgent = remaining > 0 && remaining < 10;

  return (
    <div className="mt-2 space-y-1">
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className="text-slate-600">{clamped}% sold</span>
        {urgent && (
          <span className="font-bold text-red-600">Only {remaining} left</span>
        )}
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${Math.max(clamped, 6)}%`,
            backgroundColor: themeColor,
          }}
        />
      </div>
    </div>
  );
}
