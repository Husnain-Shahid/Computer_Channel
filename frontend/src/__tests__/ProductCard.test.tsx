import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductCard } from '@/components/store/ProductCard';
import type { Product } from '@/types';

const pushMock = vi.fn();
const openQuickViewMock = vi.fn();
const toggleCompareMock = vi.fn();
const postMock = vi.fn();
let currentUser: { id: string; name: string; email: string; role: 'customer' | 'admin' } | null = null;

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: currentUser }),
}));

vi.mock('@/context/StoreUIContext', () => ({
  useStoreUI: () => ({
    openQuickView: openQuickViewMock,
    isComparing: () => false,
    toggleCompare: toggleCompareMock,
  }),
}));

vi.mock('@/lib/apiClient', () => ({
  apiClient: {
    post: (...args: unknown[]) => postMock(...args),
  },
  formatApiError: (_err: unknown, fallback: string) => fallback,
}));

const sampleProduct: Product = {
  _id: 'prod-99',
  name: 'HP ZBook Firefly G9',
  brand: 'HP',
  category: 'Laptops',
  price: 200000,
  discount: 10,
  stock: 4,
  specs: { RAM: '16 GB', Storage: '512 GB SSD' },
  averageRating: 4.8,
  reviewCount: 12,
};

describe('ProductCard component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentUser = null;
  });

  it('renders product title, brand, discount badge, effective price, and specs', () => {
    render(<ProductCard product={sampleProduct} />);

    expect(screen.getByText('HP ZBook Firefly G9')).toBeInTheDocument();
    expect(screen.getByText('HP')).toBeInTheDocument();
    expect(screen.getByText('-10%')).toBeInTheDocument();
    expect(screen.getByText('Rs. 180,000')).toBeInTheDocument();
    expect(screen.getByText('16 GB')).toBeInTheDocument();
    expect(screen.getByText('512 GB SSD')).toBeInTheDocument();
  });

  it('redirects guest user to login when clicking Add to Cart', async () => {
    const user = userEvent.setup();
    render(<ProductCard product={sampleProduct} />);

    await user.click(screen.getByRole('button', { name: /add to cart/i }));
    expect(pushMock).toHaveBeenCalledWith('/login?next=%2Fproducts%2Fprod-99');
    expect(postMock).not.toHaveBeenCalled();
  });

  it('posts to /cart and shows Added to Cart feedback for signed-in customer', async () => {
    currentUser = { id: 'u1', name: 'Ali', email: 'ali@example.com', role: 'customer' };
    postMock.mockResolvedValueOnce({ data: { ok: true } });

    const user = userEvent.setup();
    render(<ProductCard product={sampleProduct} />);

    await user.click(screen.getByRole('button', { name: /add to cart/i }));
    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith('/cart', { productId: 'prod-99', quantity: 1 });
      expect(screen.getByText('Added to Cart')).toBeInTheDocument();
    });
  });

  it('disables cart button and shows Unavailable when stock is 0', () => {
    render(<ProductCard product={{ ...sampleProduct, stock: 0 }} />);
    const btn = screen.getByRole('button', { name: /unavailable/i });
    expect(btn).toBeDisabled();
  });
});
