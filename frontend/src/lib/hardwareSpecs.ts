export interface SpecOptionGroup {
  key: string;
  label: string;
  options: string[];
}

export const HARDWARE_SPEC_GROUPS: SpecOptionGroup[] = [
  {
    key: 'RAM',
    label: 'RAM',
    options: ['32 GB', '16 GB', '12 GB', '8 GB', '4 GB', '64 GB'],
  },
  {
    key: 'RAM Type',
    label: 'RAM Type',
    options: ['DDR4', 'DDR5', 'LPDDR4X', 'LPDDR5', 'DDR3'],
  },
  {
    key: 'Processor',
    label: 'Processor',
    options: [
      'Intel Core i3',
      'Intel Core i5',
      'Intel Core i7',
      'Intel Core i9',
      'Intel Core Ultra 5',
      'Intel Core Ultra 7',
      'AMD Ryzen 5',
      'AMD Ryzen 7',
      'AMD Ryzen 9',
      'Apple M1 / M2 / M3',
    ],
  },
  {
    key: 'Processor Gen',
    label: 'Processor Gen',
    options: [
      '7th Gen',
      '8th Gen',
      '9th Gen',
      '10th Gen',
      '11th Gen',
      '12th Gen',
      '13th Gen',
      '14th Gen',
      'Ryzen 5000',
      'Ryzen 7000',
      'Ryzen 8000',
      'Apple Silicon',
    ],
  },
  {
    key: 'GPU Brand',
    label: 'GPU Brand',
    options: ['NVIDIA', 'Intel', 'AMD', 'Apple'],
  },
  {
    key: 'Drive Size',
    label: 'Drive Size',
    options: ['128 GB', '256 GB', '512 GB', '1 TB', '2 TB', '4 TB'],
  },
  {
    key: 'Drive Type',
    label: 'Drive Type',
    options: ['NVMe SSD', 'SATA SSD', 'HDD (Simple)', 'NVMe + HDD'],
  },
  {
    key: 'Screen Size',
    label: 'Screen Size',
    options: ['13" - 13.9"', '14" - 14.9"', '15" - 15.9"', '16" - 16.9"', '24"', '27"', '32"'],
  },
];

export const COLOR_OPTIONS = ['Black', 'Silver', 'Space Grey', 'White'];

export const STRUCTURED_SPEC_KEYS = new Set([
  'color',
  'ram',
  'ramtype',
  'processor',
  'processorgen',
  'gpubrand',
  'drivesize',
  'drivetype',
  'screensize',
]);

export function normalizeSpecToken(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

export function getSpecFieldKeysForCategory(categoryName: string): string[] {
  const lower = categoryName.trim().toLowerCase();
  if (lower.includes('ram') || lower.includes('memory')) {
    return ['RAM', 'RAM Type', 'Color'];
  }
  if (lower.includes('ssd') || lower.includes('hdd') || lower.includes('storage') || lower.includes('drive')) {
    return ['Drive Size', 'Drive Type', 'Color'];
  }
  if (lower.includes('monitor') || lower.includes('display')) {
    return ['Screen Size', 'Color'];
  }
  if (lower.includes('gpu') || lower.includes('graphic')) {
    return ['GPU Brand', 'RAM', 'RAM Type'];
  }
  if (lower.includes('cpu') || lower.includes('processor')) {
    return ['Processor', 'Processor Gen'];
  }
  // Laptop, Desktop PC, Custom Build, or general category -> full 3-column hardware grid
  return [
    'RAM',
    'RAM Type',
    'Color',
    'Processor',
    'Processor Gen',
    'GPU Brand',
    'Drive Size',
    'Drive Type',
    'Screen Size',
  ];
}
