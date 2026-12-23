import fs from 'fs';
import path from 'path';
import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(__dirname, '../e2e-screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const MOCK_PRODUCTS = [
  {
    _id: '65f0a1b2c3d4e5f607182901',
    name: 'HP ZBook Firefly G9',
    brand: 'HP',
    category: 'Laptops',
    price: 200000,
    discount: 10,
    finalPrice: 180000,
    stock: 6,
    isActive: true,
    specs: { RAM: '16 GB', Storage: '512 GB SSD', Processor: 'Intel Core i7' },
    averageRating: 4.9,
    reviewCount: 8,
  },
  {
    _id: '65f0a1b2c3d4e5f607182902',
    name: 'Lenovo ThinkPad T14 Used',
    brand: 'Lenovo',
    category: 'Used Laptops',
    price: 95000,
    discount: 0,
    finalPrice: 95000,
    stock: 3,
    isActive: true,
    specs: {
      'Condition Grade': 'A+',
      'Battery Health': '91%',
      Warranty: '3 Months Checking',
      'Cosmetic Condition': 'Clean chassis',
    },
  },
];

const MOCK_CATEGORIES = [
  { _id: 'cat-1', name: 'Laptops', description: 'Business and workstation laptops' },
  { _id: 'cat-2', name: 'Used Laptops', description: 'Verified pre-owned laptops' },
];

async function mockStoreApis(page: Page, options: { authenticated?: boolean } = {}) {
  let cartItems: Array<{ product: (typeof MOCK_PRODUCTS)[0]; quantity: number }> = [];

  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes('/api/sales/active')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ serverNow: new Date().toISOString(), liveEvents: [], upcomingEvent: null }),
      });
    }
    if (url.includes('/api/categories')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ categories: MOCK_CATEGORIES }),
      });
    }
    if (url.includes('/api/products')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ products: MOCK_PRODUCTS, total: MOCK_PRODUCTS.length }),
      });
    }
    if (url.includes('/api/offers/active')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ offers: [] }) });
    }
    if (url.includes('/api/daily-updates')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ updates: [] }) });
    }
    if (url.includes('/api/store-info')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          storeInfo: {
            storeName: 'Computer Channel',
            address: 'Hafeez Center, Lahore',
            openingHours: 'Mon - Sat: 11 AM - 9 PM',
            phone: '+92-42-35761234',
          },
        }),
      });
    }
    if (url.includes('/api/auth/login') && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accessToken: 'mock-jwt-token',
          user: { id: 'cust-1', name: 'Test Customer', email: 'customer@example.com', role: 'customer' },
        }),
      });
    }
    if (url.includes('/api/auth/refresh')) {
      return route.fulfill({
        status: options.authenticated ? 200 : 401,
        contentType: 'application/json',
        body: JSON.stringify(
          options.authenticated
            ? {
                accessToken: 'mock-jwt-token',
                user: { id: 'cust-1', name: 'Test Customer', email: 'customer@example.com', role: 'customer' },
              }
            : { error: 'Unauthorized' }
        ),
      });
    }
    if (url.includes('/api/auth/me')) {
      return route.fulfill({
        status: options.authenticated ? 200 : 401,
        contentType: 'application/json',
        body: JSON.stringify(
          options.authenticated
            ? { user: { id: 'cust-1', name: 'Test Customer', email: 'customer@example.com', role: 'customer' } }
            : { error: 'Unauthorized' }
        ),
      });
    }
    if (url.includes('/api/cart') && method === 'POST') {
      cartItems = [{ product: MOCK_PRODUCTS[0], quantity: 1 }];
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: cartItems }),
      });
    }
    if (url.includes('/api/cart') && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: cartItems }),
      });
    }
    if (url.includes('/api/wishlist')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) });
    }

    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

test.describe('Computer Channel E2E User Workflows', () => {
  test('homepage renders hero showcase and interactive controls without horizontal overflow', async ({ page }) => {
    await mockStoreApis(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /Modern Hardware/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Explore Store/i })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'homepage-desktop.png') });
  });

  test('catalogue workflow searches products and displays filtered cards', async ({ page }) => {
    await mockStoreApis(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/products');

    await expect(page.getByRole('heading', { name: /All Hardware & Computers/i })).toBeVisible();

    const searchInput = page.getByRole('searchbox', { name: /Filter catalog products/i });
    await expect(searchInput).toBeVisible();
    await searchInput.fill('ZBook');
    await expect(page.getByText(/ZBook/i).first()).toBeVisible();

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'catalog-desktop.png') });
  });

  test('authenticated customer can add product to cart from catalogue', async ({ page }) => {
    await mockStoreApis(page, { authenticated: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/products');

    const addBtn = page.getByRole('button', { name: /Add to Cart/i }).first();
    await expect(addBtn).toBeVisible();
    await addBtn.click();

    await expect(page.getByText('Added to Cart').first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cart-added-desktop.png') });
  });

  test('mobile viewport (390x844) keeps layout responsive with zero horizontal overflow', async ({ page }) => {
    await mockStoreApis(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /Modern Hardware/i })).toBeVisible();
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'homepage-mobile.png') });
  });
});
