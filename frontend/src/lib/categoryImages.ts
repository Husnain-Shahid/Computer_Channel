// Curated high-resolution, creative hardware & setup photography mapped dynamically by category name.

const CATEGORY_IMAGE_RULES: Array<{ keywords: string[]; url: string }> = [
  {
    keywords: ['laptop', 'notebook', 'ultrabook', 'macbook'],
    url: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['gaming', 'esport', 'rgb', 'console'],
    url: 'https://images.unsplash.com/photo-1593305841991-05c297ba4575?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['desktop', 'pc', 'workstation', 'tower', 'custom build', 'computer'],
    url: 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['monitor', 'display', 'screen'],
    url: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['gpu', 'graphics', 'vga', 'rtx', 'video card'],
    url: 'https://images.unsplash.com/photo-1591488320449-011701bb6704?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['cpu', 'processor', 'ryzen', 'intel', 'motherboard'],
    url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['ram', 'memory', 'ddr'],
    url: 'https://images.unsplash.com/photo-1562976540-1502c2145186?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['ssd', 'nvme', 'hdd', 'storage', 'drive', 'hard'],
    url: 'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['keyboard', 'mouse', 'peripherals', 'accessories', 'accessory'],
    url: 'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['headphone', 'headset', 'audio', 'speaker'],
    url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['network', 'router', 'wifi', 'switch'],
    url: 'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['printer', 'scanner', 'office'],
    url: 'https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['phone', 'mobile', 'smartphone', 'tablet'],
    url: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80',
  },
  {
    keywords: ['camera', 'webcam'],
    url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80',
  },
];

const FALLBACK_TECH_IMAGES = [
  'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=900&q=80',
];

export const DEFAULT_CATEGORY_FALLBACK =
  'https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&w=900&q=80';

export function resolveCategoryImage(categoryName: string, customUrl?: string): string {
  if (customUrl && customUrl.trim()) {
    return customUrl.trim();
  }
  const lower = (categoryName || '').toLowerCase();
  for (const rule of CATEGORY_IMAGE_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.url;
    }
  }
  // Deterministic fallback based on category name hash so different custom categories get distinct photos
  let hash = 0;
  for (let i = 0; i < lower.length; i += 1) {
    hash = (hash * 31 + lower.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_TECH_IMAGES[hash % FALLBACK_TECH_IMAGES.length];
}
