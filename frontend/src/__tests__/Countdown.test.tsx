import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Countdown } from '@/components/store/sale/Countdown';

describe('Countdown component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders remaining days, hours, minutes, seconds and ticks down', async () => {
    const serverNow = '2026-06-15T12:00:00.000Z';
    const targetDate = '2026-06-16T13:02:05.000Z'; // 1d 1h 2m 5s
    vi.setSystemTime(new Date(serverNow));

    render(<Countdown targetDate={targetDate} serverNow={serverNow} />);

    expect(screen.getAllByText('01')).toHaveLength(2);
    expect(screen.getByText('02')).toBeInTheDocument();
    expect(screen.getByText('05')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('04')).toBeInTheDocument();
  });

  it('fires onComplete when countdown reaches zero', async () => {
    const onComplete = vi.fn();
    const serverNow = '2026-06-15T12:00:00.000Z';
    const targetDate = '2026-06-15T12:00:02.000Z';
    vi.setSystemTime(new Date(serverNow));

    render(
      <Countdown
        targetDate={targetDate}
        serverNow={serverNow}
        onComplete={onComplete}
        compact
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByText('00:00:00')).toBeInTheDocument();
  });
});
