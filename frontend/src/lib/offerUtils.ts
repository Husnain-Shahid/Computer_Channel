import type { SaleStatus } from '@/types';

export function getOfferStatus(
  offer: { isActive: boolean; startDate: string; endDate: string },
  now = new Date()
): SaleStatus {
  if (!offer.isActive) return 'paused';
  const nowMs = now.getTime();
  const startMs = new Date(offer.startDate).getTime();
  const endMs = new Date(offer.endDate).getTime();
  if (nowMs < startMs) return 'scheduled';
  if (nowMs > endMs) return 'ended';
  return 'live';
}

export function slugifyOfferLocal(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base || ['admin', 'new', 'api', 'offers', 'active'].includes(base)) {
    return `${base || 'offer'}-deal`;
  }
  return base;
}

export function utcToPktInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pktMs = d.getTime() + 5 * 60 * 60 * 1000;
  return new Date(pktMs).toISOString().slice(0, 16);
}

export function pktInputToUtcIso(val: string): string {
  if (!val) return '';
  const d = new Date(`${val}:00+05:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export function formatPKT(iso: string): string {
  return new Date(iso).toLocaleString('en-PK', {
    timeZone: 'Asia/Karachi',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatEndsIn(endIso: string): string {
  const diff = new Date(endIso).getTime() - Date.now();
  if (diff <= 0) return 'ending';
  const totalHrs = Math.floor(diff / 3600_000);
  const days = Math.floor(totalHrs / 24);
  const hrs = totalHrs % 24;
  if (days > 0) return `ends in ${days}d ${hrs}h`;
  const mins = Math.floor((diff % 3600_000) / 60_000);
  return `ends in ${hrs}h ${mins}m`;
}
