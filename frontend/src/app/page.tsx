import type { Metadata } from 'next';
import { HomeClient } from '@/components/store/home/HomeClient';
import { fetchServerJson } from '@/lib/serverApi';
import type { Category, DailyUpdate, Offer, Product } from '@/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Computer Channel — Smart Computer Store & Inventory System',
  description:
    'Join the digital revolution. Shop new & certified pre-owned laptops, desktop computers, gaming hardware, and peripherals with real-time stock at Computer Channel.',
};

export default async function HomePage() {
  const [pRes, cRes, oRes, uRes] = await Promise.all([
    fetchServerJson<{ products: Product[] }>('/products?limit=60&sort=newest'),
    fetchServerJson<{ categories: Category[] }>('/categories'),
    fetchServerJson<{ offers: Offer[] }>('/offers/active'),
    fetchServerJson<{ updates: DailyUpdate[] }>('/daily-updates'),
  ]);

  return (
    <HomeClient
      initialProducts={pRes?.products || []}
      initialCategories={cRes?.categories || []}
      initialOffers={oRes?.offers || []}
      initialUpdates={uRes?.updates || []}
    />
  );
}
