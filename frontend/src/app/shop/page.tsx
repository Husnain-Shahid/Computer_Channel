import Shop from '@/components/shop/Shop';
export const metadata = {
  robots: { index: false },
  manifest: '/shop.webmanifest',
  title: 'Shop counter',
};
export default function Page() {
  return <Shop start="sale" />;
}
