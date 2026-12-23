import {
  COLOR_OPTIONS,
  HARDWARE_SPEC_GROUPS,
  normalizeSpecToken,
} from '@/lib/hardwareSpecs';
import {
  getEffectivePrice,
  getSupportedCategories,
  isUsedLaptopProduct,
} from '@/lib/productUtils';
import type { Category, Product } from '@/types';

export type ConditionFilter = 'all' | 'new' | 'used';

function getSpecValue(
  specs: Record<string, string | number | boolean> | undefined,
  targetKey: string
): string | null {
  if (!specs) return null;
  const targetNorm = normalizeSpecToken(targetKey);
  for (const [k, v] of Object.entries(specs)) {
    if (normalizeSpecToken(k) === targetNorm) {
      return String(v).trim();
    }
  }
  return null;
}

export function buildCatalog(allProducts: Product[], categories: Category[], params: URLSearchParams) {
  const category = params.get('category') || '';
  const condition = params.get('condition');
  const search = params.get('search') || '';
  const sort = params.get('sort');
  const minPrice = params.get('min') || '';
  const maxPrice = params.get('max') || '';
  const discountOnly = params.has('discount');
  const inStockOnly = params.has('stock');
  const selectedBrands = params.getAll('brand');
  const selectedColors = params.getAll('color');
  const selectedSpecs = Object.fromEntries(HARDWARE_SPEC_GROUPS.map(({ key }) =>
    [key, params.getAll('spec.' + key)] as const
  ));
  const requestedPage = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);

  const supportedCategories = getSupportedCategories(categories, allProducts);

  const scopedProducts = (() => {
    if (!category) return allProducts;
    return allProducts.filter((p) => p.category.toLowerCase() === category.toLowerCase());
  })();

  const conditionCounts = (() => {
    let usedCount = 0;
    let newCount = 0;
    for (const p of scopedProducts) {
      if (isUsedLaptopProduct(p)) usedCount += 1;
      else newCount += 1;
    }
    return { all: scopedProducts.length, newCount, usedCount };
  })();

  const brandFacets = (() => {
    const counts = new Map<string, number>();
    for (const p of scopedProducts) {
      if (p.brand) counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  })();

  const colorFacets = (() => {
    const counts = new Map<string, number>();
    for (const c of COLOR_OPTIONS) counts.set(c, 0);
    for (const p of scopedProducts) {
      const val = getSpecValue(p.specs, 'Color');
      if (val) {
        const existingKey =
          Array.from(counts.keys()).find(
            (k) => normalizeSpecToken(k) === normalizeSpecToken(val)
          ) || val;
        counts.set(existingKey, (counts.get(existingKey) || 0) + 1);
      }
    }
    return Array.from(counts.entries());
  })();

  const specSectionsWithCounts = (() => {
    return HARDWARE_SPEC_GROUPS.map((sec) => {
      const counts = new Map<string, number>();
      for (const defVal of sec.options) counts.set(defVal, 0);

      for (const p of scopedProducts) {
        const val = getSpecValue(p.specs, sec.key);
        if (val) {
          const match =
            Array.from(counts.keys()).find(
              (k) => normalizeSpecToken(k) === normalizeSpecToken(val)
            ) || val;
          counts.set(match, (counts.get(match) || 0) + 1);
        }
      }

      return {
        key: sec.key,
        label: sec.label,
        options: Array.from(counts.entries()),
      };
    });
  })();

  const filteredProducts = (() => {
    const q = search.trim().toLowerCase();
    const min = minPrice !== '' ? Number(minPrice) : null;
    const max = maxPrice !== '' ? Number(maxPrice) : null;

    const result = scopedProducts.filter((p) => {
      if (condition === 'used' && !isUsedLaptopProduct(p)) return false;
      if (condition === 'new' && isUsedLaptopProduct(p)) return false;

      if (
        selectedBrands.length > 0 &&
        !selectedBrands.some((b) => b.toLowerCase() === p.brand.toLowerCase())
      ) {
        return false;
      }

      if (selectedColors.length > 0) {
        const prodColor = getSpecValue(p.specs, 'Color');
        if (
          !prodColor ||
          !selectedColors.some((c) => normalizeSpecToken(c) === normalizeSpecToken(prodColor))
        ) {
          return false;
        }
      }

      if (discountOnly && (p.discount || 0) <= 0 && !p.sale) return false;
      if (inStockOnly && (p.stock || 0) <= 0) return false;

      const effectivePrice = getEffectivePrice(p);
      if (min !== null && !Number.isNaN(min) && effectivePrice < min) return false;
      if (max !== null && !Number.isNaN(max) && effectivePrice > max) return false;

      if (q) {
        const specHay = Object.values(p.specs || {}).join(' ');
        const hay = `${p.name} ${p.brand} ${p.category} ${p.description || ''} ${specHay}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      for (const [specKey, allowedVals] of Object.entries(selectedSpecs)) {
        if (allowedVals.length === 0) continue;
        const prodVal = getSpecValue(p.specs, specKey);
        if (
          !prodVal ||
          !allowedVals.some(
            (allowed) => normalizeSpecToken(allowed) === normalizeSpecToken(prodVal)
          )
        ) {
          return false;
        }
      }

      return true;
    });

    if (sort === 'price_asc') {
      return [...result].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    }
    if (sort === 'price_desc') {
      return [...result].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    }
    if (sort === 'discount_desc') {
      return [...result].sort((a, b) => (b.discount || 0) - (a.discount || 0));
    }
    return result;
  })();

  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const paginatedProducts = filteredProducts.slice((page - 1) * pageSize, page * pageSize);

  return {
    supportedCategories, conditionCounts, brandFacets, colorFacets, specSectionsWithCounts,
    totalPages, page, paginatedProducts, total: filteredProducts.length, allCount: allProducts.length,
  };
}

export type CatalogPage = ReturnType<typeof buildCatalog>;
