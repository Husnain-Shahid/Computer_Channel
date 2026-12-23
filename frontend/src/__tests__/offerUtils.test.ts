import { describe, expect, it, vi } from 'vitest';
import {
  formatEndsIn,
  formatPKT,
  getOfferStatus,
  pktInputToUtcIso,
  slugifyOfferLocal,
  utcToPktInput,
} from '@/lib/offerUtils';

describe('offerUtils', () => {
  it('determines offer status across paused, scheduled, ended, and live states', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');
    expect(
      getOfferStatus({ isActive: false, startDate: '2026-06-01T00:00:00Z', endDate: '2026-06-30T00:00:00Z' }, now)
    ).toBe('paused');
    expect(
      getOfferStatus({ isActive: true, startDate: '2026-06-20T00:00:00Z', endDate: '2026-06-30T00:00:00Z' }, now)
    ).toBe('scheduled');
    expect(
      getOfferStatus({ isActive: true, startDate: '2026-06-01T00:00:00Z', endDate: '2026-06-10T00:00:00Z' }, now)
    ).toBe('ended');
    expect(
      getOfferStatus({ isActive: true, startDate: '2026-06-01T00:00:00Z', endDate: '2026-06-30T00:00:00Z' }, now)
    ).toBe('live');
  });

  it('slugifies titles safely and guards reserved route names', () => {
    expect(slugifyOfferLocal('Summer Flash Sale 2026!')).toBe('summer-flash-sale-2026');
    expect(slugifyOfferLocal('admin')).toBe('admin-deal');
    expect(slugifyOfferLocal('   ')).toBe('offer-deal');
  });

  it('converts UTC ISO strings to PKT (+05:00) datetime-local and back', () => {
    const utcIso = '2026-06-15T10:30:00.000Z';
    const pktLocal = utcToPktInput(utcIso);
    expect(pktLocal).toBe('2026-06-15T15:30');
    expect(pktInputToUtcIso(pktLocal)).toBe(utcIso);
    expect(utcToPktInput('invalid')).toBe('');
    expect(pktInputToUtcIso('')).toBe('');
  });

  it('formats PKT timestamps and remaining time strings', () => {
    expect(formatPKT('2026-06-15T10:30:00.000Z')).toContain('2026');

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    expect(formatEndsIn('2026-06-15T11:00:00.000Z')).toBe('ending');
    expect(formatEndsIn('2026-06-17T14:00:00.000Z')).toBe('ends in 2d 2h');
    expect(formatEndsIn('2026-06-15T15:25:00.000Z')).toBe('ends in 3h 25m');
    vi.useRealTimers();
  });
});
