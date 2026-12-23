import type { Category, Product } from '@/types';

export interface VerifiedUsedDetails {
  conditionGrade: string | null;
  batteryHealth: string | null;
  warranty: string | null;
  cosmeticCondition: string | null;
}

export function getEffectivePrice(product: Product): number {
  if (typeof product.finalPrice === 'number' && !Number.isNaN(product.finalPrice)) {
    return Math.round(product.finalPrice);
  }
  const price = product.price ?? 0;
  const discount = product.discount ?? 0;
  return discount > 0 ? Math.round(price * (1 - discount / 100)) : price;
}

export function getPrimaryProductImage(product: Product): string | null {
  return product.images?.find((img) => img.isPrimary)?.url || product.images?.[0]?.url || null;
}

export function getSpecEntry(
  specs: Record<string, string | number | boolean> | undefined,
  candidateKeys: string[]
): string | null {
  if (!specs) return null;
  const entries = Object.entries(specs);
  for (const candidate of candidateKeys) {
    const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
    const found = entries.find(
      ([k, v]) =>
        v !== undefined &&
        v !== null &&
        String(v).trim() !== '' &&
        k.toLowerCase().replace(/[^a-z0-9]/g, '') === normCandidate
    );
    if (found) {
      return String(found[1]).trim();
    }
  }
  return null;
}

/**
 * Extracts ONLY verified used/refurbished attributes present in a product's specs.
 * Never fabricates or defaults missing information.
 */
export function extractVerifiedUsedDetails(product: Product): VerifiedUsedDetails {
  return {
    conditionGrade: getSpecEntry(product.specs, [
      'Condition Grade',
      'Condition',
      'Grade',
      'Laptop Condition',
    ]),
    batteryHealth: getSpecEntry(product.specs, [
      'Battery Health',
      'Battery',
      'Battery Capacity',
      'Battery Condition',
    ]),
    warranty: getSpecEntry(product.specs, [
      'Warranty',
      'Warranty Info',
      'Warranty Period',
      'Checking Warranty',
    ]),
    cosmeticCondition: getSpecEntry(product.specs, [
      'Cosmetic Condition',
      'Cosmetic',
      'Body Condition',
      'Physical Condition',
    ]),
  };
}

/**
 * Determines whether a product genuinely represents a used / pre-owned / refurbished unit
 * strictly from verified fields in product data.
 */
export function isUsedLaptopProduct(product: Product): boolean {
  const catLower = (product.category || '').toLowerCase();
  const nameLower = (product.name || '').toLowerCase();
  const descLower = (product.description || '').toLowerCase();

  const usedKeywordRegex = /\b(used|pre-owned|preowned|refurbished|open[- ]box|second[- ]hand)\b/i;

  if (usedKeywordRegex.test(catLower) || usedKeywordRegex.test(nameLower) || usedKeywordRegex.test(descLower)) {
    return true;
  }

  const usedDetails = extractVerifiedUsedDetails(product);
  if (usedDetails.batteryHealth || usedDetails.cosmeticCondition) {
    return true;
  }
  if (usedDetails.conditionGrade) {
    const grade = usedDetails.conditionGrade.toLowerCase();
    if (!/\b(new|brand new|sealed)\b/i.test(grade)) {
      return true;
    }
  }

  return false;
}

/**
 * Determines whether a category in DB should be shown on the storefront:
 * keeps categories that have at least one active product OR have a configured image/description.
 * Filters out blank test categories with zero products and no configured media.
 */
export function getSupportedCategories(
  categories: Category[],
  products: Product[]
): Array<Category & { productCount: number; brands: string[]; sampleImage?: string }> {
  const byCategory = new Map<string, Product[]>();
  for (const p of products) {
    if (!p.category) continue;
    const key = p.category.trim().toLowerCase();
    const list = byCategory.get(key) || [];
    list.push(p);
    byCategory.set(key, list);
  }

  const seen = new Set<string>();
  const result: Array<Category & { productCount: number; brands: string[]; sampleImage?: string }> = [];

  for (const cat of categories) {
    const key = cat.name.trim().toLowerCase();
    seen.add(key);
    const matchedProducts = byCategory.get(key) || [];
    const hasCustomMedia = Boolean(cat.imageUrl && cat.imageUrl.trim());
    const hasDescription = Boolean(cat.description && cat.description.trim());

    if (matchedProducts.length === 0 && !hasCustomMedia && !hasDescription) {
      continue;
    }

    const brands = Array.from(
      new Set(matchedProducts.map((p) => p.brand).filter((b): b is string => Boolean(b && b.trim())))
    );
    const sampleImage = matchedProducts
      .map((p) => getPrimaryProductImage(p))
      .find((u): u is string => Boolean(u));

    result.push({
      ...cat,
      productCount: matchedProducts.length,
      brands,
      sampleImage,
    });
  }

  // Also surface any category present on products even if missing from categories collection
  for (const [key, matchedProducts] of byCategory.entries()) {
    if (seen.has(key) || matchedProducts.length === 0) continue;
    const displayName = matchedProducts[0].category;
    const brands = Array.from(
      new Set(matchedProducts.map((p) => p.brand).filter((b): b is string => Boolean(b && b.trim())))
    );
    const sampleImage = matchedProducts
      .map((p) => getPrimaryProductImage(p))
      .find((u): u is string => Boolean(u));

    result.push({
      _id: `derived-${key}`,
      name: displayName,
      slug: key.replace(/[^a-z0-9]+/g, '-'),
      productCount: matchedProducts.length,
      brands,
      sampleImage,
    });
  }

  return result;
}

/**
 * Scores a product by verified merchandising completeness (image, structured specs, reasonable name/price)
 * so rich catalog items naturally surface first in Hero and Featured editorial spots.
 */
export function scoreProductRichness(product: Product): number {
  let score = 0;
  if (getPrimaryProductImage(product)) score += 40;
  const specCount = Object.values(product.specs || {}).filter(
    (v) => v !== undefined && v !== null && String(v).trim() !== ''
  ).length;
  score += Math.min(specCount * 5, 30);
  if ((product.discount || 0) > 0) score += 10;
  if (product.sale) score += 12;
  if (product.description && product.description.trim().length > 10) score += 6;
  if ((product.stock || 0) > 0) score += 10;
  // Prefer realistic hardware product entries over very short placeholder names
  if (product.name && product.name.trim().length >= 8) score += 8;
  if (/laptop/i.test(product.category || '')) score += 6;
  return score;
}

export function getCategoryDescriptor(categoryName: string): {
  eyebrow: string;
  tagline: string;
} {
  const lower = categoryName.toLowerCase();
  if (/used|refurb|pre-owned/i.test(lower)) {
    return {
      eyebrow: 'Certified Pre-Owned',
      tagline: 'Inspected hardware with verified condition & warranty specs',
    };
  }
  if (/laptop|notebook|ultrabook/i.test(lower)) {
    return {
      eyebrow: 'Portable Workstations',
      tagline: 'Ultrabooks, business series & mobile computing',
    };
  }
  if (/gam|esport|rtx/i.test(lower)) {
    return {
      eyebrow: 'Gaming Equipment',
      tagline: 'High-refresh rigs, GPUs & performance peripherals',
    };
  }
  if (/pc|desktop|workstation|tower/i.test(lower)) {
    return {
      eyebrow: 'Desktop Computers',
      tagline: 'Custom towers, workstations & enterprise systems',
    };
  }
  if (/key|mouse|access|periph|audio|monitor|ssd|ram/i.test(lower)) {
    return {
      eyebrow: 'Computer Accessories',
      tagline: 'Mechanical keyboards, peripherals & component upgrades',
    };
  }
  return {
    eyebrow: 'Hardware Collection',
    tagline: 'Verified stock ready for immediate dispatch',
  };
}
