export type Supported3DMode = 'laptop' | 'pc' | 'gaming' | 'keyboard' | 'audio';

export function resolveCategory3DMode(categoryName: string): Supported3DMode | null {
  const lower = (categoryName || '').toLowerCase();
  if (/laptop|notebook|ultrabook|macbook/i.test(lower)) return 'laptop';
  if (/\bpc\b|desktop|workstation|tower/i.test(lower)) return 'pc';
  if (/gam|esport|mouse|rtx/i.test(lower)) return 'gaming';
  if (/key\s*board|keyboard|periph|accessor/i.test(lower)) return 'keyboard';
  if (/headphone|headset|audio|speaker/i.test(lower)) return 'audio';
  return null;
}

export interface LaptopFinishOption {
  id: string;
  label: string;
  swatchHex: string;
  bodyHex: string;
  deckHex: string;
  metalness: number;
  roughness: number;
  keyGlowHex: string;
  primaryHex: string;
  accentHex: string;
}

export const LAPTOP_FINISHES: LaptopFinishOption[] = [
  {
    id: 'silver',
    label: 'Natural Silver',
    swatchHex: '#d5dbe3',
    bodyHex: '#d4dae2',
    deckHex: '#9ba6b5',
    metalness: 0.92,
    roughness: 0.2,
    keyGlowHex: '#e2e8f0',
    primaryHex: '#1d4ed8',
    accentHex: '#f45e0c',
  },
  {
    id: 'space-grey',
    label: 'Meteor Titanium',
    swatchHex: '#687486',
    bodyHex: '#596577',
    deckHex: '#3f4a59',
    metalness: 0.89,
    roughness: 0.22,
    keyGlowHex: '#f1f5f9',
    primaryHex: '#0b4392',
    accentHex: '#f45e0c',
  },
  {
    id: 'black',
    label: 'Nightfall Black',
    swatchHex: '#1f2530',
    bodyHex: '#1b2029',
    deckHex: '#131822',
    metalness: 0.82,
    roughness: 0.26,
    keyGlowHex: '#e8d7bd',
    primaryHex: '#1d4ed8',
    accentHex: '#f45e0c',
  },
  {
    id: 'cobalt',
    label: 'Dragonfly Slate',
    swatchHex: '#183766',
    bodyHex: '#16335d',
    deckHex: '#0e2342',
    metalness: 0.88,
    roughness: 0.22,
    keyGlowHex: '#93c5fd',
    primaryHex: '#1d4ed8',
    accentHex: '#f45e0c',
  },
];
