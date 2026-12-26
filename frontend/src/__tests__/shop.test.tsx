import { render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { it, expect, vi, afterEach } from 'vitest';
import Shop from '@/components/shop/Shop';
const { post, get } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('@/lib/apiClient', () => ({
  apiClient: { post, get },
  formatApiError: () => 'Retry bill',
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { email: 'employee@example.com' } }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  sessionStorage.clear();
});
it('holds, resumes and retries the exact same POS bill without changing the checkout key', async () => {
  const u = userEvent.setup();
  get.mockImplementation(async (path) => ({
    data: path.endsWith('/me')
      ? {
          email: 'employee@example.com',
          role: 'cashier',
          actions: ['sale', 'quote', 'open', 'close'],
        }
      : {
          items: [{ id: 'test', name: 'Laptop', pos: 7, price: 5000000 }],
          total: 1,
        },
  }));
  post.mockRejectedValueOnce(new Error('Network')).mockResolvedValueOnce({
    data: {
      ref: 'SALE-123',
      kind: 'sale',
      at: new Date().toISOString(),
      total: 5000000,
      lines: [],
    },
  });
  render(<Shop />);
  await u.click(await screen.findByText('Laptop'));
  expect(screen.queryByText('Stock & pricing')).toBeNull();
  expect(screen.queryByText('Admin console')).toBeNull();
  await u.click(screen.getByLabelText('Increase quantity'));
  expect(screen.getByRole('heading', { name: 'Rs 100,000' })).toBeTruthy();
  await u.click(screen.getByLabelText('Decrease quantity'));
  await u.click(screen.getByText('Hold items'));
  await u.click(screen.getByText('Resume #1'));
  await u.click(screen.getByText('All bank'));
  expect(screen.getByText('All bank').getAttribute('aria-pressed')).toBe(
    'true',
  );
  await u.click(screen.getByText('Complete sale'));
  await screen.findByText('Retry bill');
  await u.click(screen.getByText('Complete sale'));
  await screen.findByRole('dialog');
  expect(post.mock.calls[0][1]).toEqual(post.mock.calls[1][1]);
  expect(post.mock.calls[0][1].payments).toEqual([
    { method: 'Bank', amount: 5000000 },
  ]);
});
it('keeps unknown profit distinct from zero and applies date filters', async () => {
  const u = userEvent.setup();
  get.mockImplementation(async (path) => ({
    data: path.endsWith('/me')
      ? { email: 'owner@example.com', role: 'owner', actions: ['reports'] }
      : { items: [], total: 1, totals: { revenue: 5000, unknown: 1 } },
  }));
  render(<Shop start="history" />);
  expect(await screen.findAllByText('Missing costs')).toHaveLength(2);
  await u.click(screen.getByText('Today'));
  await waitFor(() =>
    expect(get.mock.calls.at(-1)?.[1]?.params?.from).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    ),
  );
});
