'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import type { Product } from '@/types';

interface StoreUIContextValue {
  quickViewProduct: Product | null;
  openQuickView: (product: Product) => void;
  closeQuickView: () => void;
  compareList: Product[];
  isComparing: (productId: string) => boolean;
  toggleCompare: (product: Product) => void;
  removeCompare: (productId: string) => void;
  clearCompare: () => void;
  compareModalOpen: boolean;
  setCompareModalOpen: (open: boolean) => void;
  compareNotice: string;
  cartDrawerOpen: boolean;
  openCartDrawer: () => void;
  closeCartDrawer: () => void;
}

const StoreUIContext = createContext<StoreUIContextValue | null>(null);

export function StoreUIProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [quickViewState, setQuickViewState] = useState<{
    product: Product;
    route: string;
  } | null>(null);
  const [compareList, setCompareList] = useState<Product[]>([]);
  const [compareModalRoute, setCompareModalRoute] = useState<string | null>(null);
  const [compareNotice, setCompareNotice] = useState('');
  const [cartDrawerRoute, setCartDrawerRoute] = useState<string | null>(null);

  const quickViewProduct =
    quickViewState && quickViewState.route === pathname ? quickViewState.product : null;
  const compareModalOpen = compareModalRoute === pathname;
  const cartDrawerOpen = cartDrawerRoute === pathname;

  const openCartDrawer = useCallback(() => {
    setCartDrawerRoute(pathname);
  }, [pathname]);

  const closeCartDrawer = useCallback(() => {
    setCartDrawerRoute(null);
  }, []);

  const openQuickView = useCallback(
    (product: Product) => {
      setQuickViewState({ product, route: pathname });
    },
    [pathname]
  );

  const closeQuickView = useCallback(() => {
    setQuickViewState(null);
  }, []);

  const setCompareModalOpen = useCallback(
    (open: boolean) => {
      setCompareModalRoute(open ? pathname : null);
    },
    [pathname]
  );

  const isComparing = useCallback(
    (productId: string) => compareList.some((p) => p._id === productId),
    [compareList]
  );

  const toggleCompare = useCallback((product: Product) => {
    setCompareList((prev) => {
      const exists = prev.some((p) => p._id === product._id);
      if (exists) {
        return prev.filter((p) => p._id !== product._id);
      }
      if (prev.length >= 3) {
        setCompareNotice('You can compare up to 3 products side by side.');
        setTimeout(() => setCompareNotice(''), 2500);
        return prev;
      }
      return [...prev, product];
    });
  }, []);

  const removeCompare = useCallback((productId: string) => {
    setCompareList((prev) => prev.filter((p) => p._id !== productId));
  }, []);

  const clearCompare = useCallback(() => {
    setCompareList([]);
    setCompareModalRoute(null);
  }, []);

  const value = useMemo(
    () => ({
      quickViewProduct,
      openQuickView,
      closeQuickView,
      compareList,
      isComparing,
      toggleCompare,
      removeCompare,
      clearCompare,
      compareModalOpen,
      setCompareModalOpen,
      compareNotice,
      cartDrawerOpen,
      openCartDrawer,
      closeCartDrawer,
    }),
    [
      quickViewProduct,
      openQuickView,
      closeQuickView,
      compareList,
      isComparing,
      toggleCompare,
      removeCompare,
      clearCompare,
      compareModalOpen,
      setCompareModalOpen,
      compareNotice,
      cartDrawerOpen,
      openCartDrawer,
      closeCartDrawer,
    ]
  );

  return <StoreUIContext.Provider value={value}>{children}</StoreUIContext.Provider>;
}

export function useStoreUI(): StoreUIContextValue {
  const ctx = useContext(StoreUIContext);
  if (!ctx) {
    throw new Error('useStoreUI must be used inside StoreUIProvider');
  }
  return ctx;
}
