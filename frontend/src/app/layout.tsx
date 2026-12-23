import { StoreMetrics } from '@/components/StoreMetrics';
import { siteOrigin } from '@/lib/storeSeo';
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Space_Grotesk } from 'next/font/google';
import { AuthProvider } from '@/context/AuthContext';
import { StoreUIProvider } from '@/context/StoreUIContext';
import { SaleSplash } from '@/components/store/sale/SaleSplash';
import { StoreOverlays } from '@/components/store/StoreOverlays';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
  weight: ['500', '600', '700'],
});

export const metadata: Metadata = {
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
  metadataBase: new URL(siteOrigin),
  title: 'Computer Channel — Smart Computer Store & Inventory System',
  description:
    'Shop new & certified laptops, desktop computers, gaming rigs, GPUs, CPUs, RAM, SSDs, and PC peripherals with real-time stock and order tracking at Computer Channel.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col overflow-x-clip bg-white text-slate-900">
        <StoreMetrics />
        <AuthProvider>
          <StoreUIProvider>
            <SaleSplash />
            {children}
            <StoreOverlays />
          </StoreUIProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
