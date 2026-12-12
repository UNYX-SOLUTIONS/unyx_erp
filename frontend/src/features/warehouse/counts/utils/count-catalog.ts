// frontend/src/features/warehouse/counts/utils/count-catalog.ts

import type {
  CountType,
  CountVariantScope,
  CountWarehouse,
} from '../types/inventory-count.types';

export interface CountLocationOption {
  code: string;
  zone: string;
  variants: number;
}

export interface CountZoneOption {
  name: string;
  description: string | null;
}

export interface CountRecordTemplate {
  variantId: string;
  name: string;
  sku: string;
  expected: number;
}

export const COUNT_WAREHOUSES: CountWarehouse[] = [
  {
    code: 'UIO',
    city: 'Quito',
    name: 'Quito',
    responsible: 'Luis Torres',
  },
  {
    code: 'GYE',
    city: 'Guayaquil',
    name: 'Guayaquil',
    responsible: 'Carlos Vera',
  },
  {
    code: 'CUE',
    city: 'Cuenca',
    name: 'Cuenca',
    responsible: 'María López',
  },
];

export const COUNT_RESPONSIBLES = Array.from(
  new Set(COUNT_WAREHOUSES.map((warehouse) => warehouse.responsible))
);

export const COUNT_TYPE_LABEL: Record<CountType, string> = {
  GENERAL: 'General',
  LOCATION: 'Por ubicación',
  SELECTIVE: 'Selectivo',
};

export const COUNT_ZONES: Record<string, CountZoneOption[]> = {
  GYE: [
    { name: 'Zona A', description: 'Almacenamiento principal' },
    { name: 'Zona B', description: 'Almacenamiento secundario' },
    { name: 'Zona C', description: 'Productos voluminosos' },
    { name: 'Zona de productos no disponibles', description: null },
    { name: 'Zona de preparación y despacho', description: null },
  ],
  UIO: [
    { name: 'Zona A', description: 'Almacenamiento principal' },
    { name: 'Zona B', description: 'Almacenamiento secundario' },
    { name: 'Zona de productos no disponibles', description: null },
    { name: 'Zona de preparación y despacho', description: null },
  ],
  CUE: [
    { name: 'Zona A', description: 'Almacenamiento principal' },
    { name: 'Zona B', description: 'Almacenamiento secundario' },
    { name: 'Zona de productos no disponibles', description: null },
  ],
};

export const COUNT_LOCATIONS: Record<string, CountLocationOption[]> = {
  GYE: [
    { code: 'A01-R01-N01', zone: 'Zona A', variants: 8 },
    { code: 'A01-R01-N02', zone: 'Zona A', variants: 6 },
    { code: 'A01-R02-N01', zone: 'Zona A', variants: 10 },
    { code: 'A01-R02-N02', zone: 'Zona A', variants: 5 },
    { code: 'B01-R01-N01', zone: 'Zona B', variants: 12 },
    { code: 'B01-R01-N02', zone: 'Zona B', variants: 7 },
  ],
  UIO: [
    { code: 'A01-R02-N01', zone: 'Zona A', variants: 8 },
    { code: 'A01-R02-N02', zone: 'Zona A', variants: 5 },
    { code: 'A02-R01-N01', zone: 'Zona A', variants: 10 },
    { code: 'B01-R01-N01', zone: 'Zona B', variants: 12 },
    { code: 'B01-R01-N02', zone: 'Zona B', variants: 7 },
  ],
  CUE: [
    { code: 'C01-R01-N01', zone: 'Zona A', variants: 6 },
    { code: 'C01-R01-N02', zone: 'Zona A', variants: 4 },
    { code: 'C02-R02-N01', zone: 'Zona B', variants: 8 },
    { code: 'C02-R02-N02', zone: 'Zona B', variants: 5 },
  ],
};

export const COUNT_VARIANTS: Record<string, CountVariantScope[]> = {
  GYE: [
    {
      variantId: 'var-adahia-gris',
      name: 'ADAHIA GRIS',
      sku: 'WR211-G',
      locations: 3,
      estimatedRecords: 3,
      countedRecords: 0,
    },
    {
      variantId: 'var-adriana-beige',
      name: 'ADRIANA BEIGE',
      sku: 'WR305-B',
      locations: 2,
      estimatedRecords: 2,
      countedRecords: 0,
    },
    {
      variantId: 'var-adahia-negro',
      name: 'ADAHIA NEGRO',
      sku: 'WR211-BLACK',
      locations: 1,
      estimatedRecords: 1,
      countedRecords: 0,
    },
    {
      variantId: 'var-adahia-beige',
      name: 'ADAHIA BEIGE',
      sku: 'WR211B',
      locations: 2,
      estimatedRecords: 2,
      countedRecords: 0,
    },
    {
      variantId: 'var-milan-negra',
      name: 'MILAN NEGRA',
      sku: 'MIL-001-N',
      locations: 1,
      estimatedRecords: 1,
      countedRecords: 0,
    },
  ],
  UIO: [
    {
      variantId: 'var-adahia-gris',
      name: 'ADAHIA GRIS',
      sku: 'WR211-G',
      locations: 2,
      estimatedRecords: 2,
      countedRecords: 0,
    },
    {
      variantId: 'var-adriana-beige',
      name: 'ADRIANA BEIGE',
      sku: 'WR305-B',
      locations: 2,
      estimatedRecords: 2,
      countedRecords: 0,
    },
    {
      variantId: 'var-adahia-negro',
      name: 'ADAHIA NEGRO',
      sku: 'WR211-BLACK',
      locations: 1,
      estimatedRecords: 1,
      countedRecords: 0,
    },
    {
      variantId: 'var-milan-negra',
      name: 'MILAN NEGRA',
      sku: 'MIL-001-N',
      locations: 1,
      estimatedRecords: 1,
      countedRecords: 0,
    },
  ],
  CUE: [
    {
      variantId: 'var-adahia-gris',
      name: 'ADAHIA GRIS',
      sku: 'WR211-G',
      locations: 2,
      estimatedRecords: 2,
      countedRecords: 0,
    },
    {
      variantId: 'var-adriana-beige',
      name: 'ADRIANA BEIGE',
      sku: 'WR305-B',
      locations: 2,
      estimatedRecords: 2,
      countedRecords: 0,
    },
    {
      variantId: 'var-adahia-negro',
      name: 'ADAHIA NEGRO',
      sku: 'WR211-BLACK',
      locations: 1,
      estimatedRecords: 1,
      countedRecords: 0,
    },
  ],
};

export const COUNT_SCOPE_ESTIMATES: Record<
  string,
  { locations: number; variants: number; records: number }
> = {
  GYE: { locations: 24, variants: 180, records: 245 },
  UIO: { locations: 20, variants: 150, records: 210 },
  CUE: { locations: 12, variants: 90, records: 120 },
};

export function getCountWarehouse(code: string): CountWarehouse {
  return (
    COUNT_WAREHOUSES.find((warehouse) => warehouse.code === code) ??
    COUNT_WAREHOUSES[0]
  );
}

export function getCountZones(warehouseCode: string): CountZoneOption[] {
  return COUNT_ZONES[warehouseCode] ?? COUNT_ZONES.GYE;
}

export function getCountLocations(warehouseCode: string): CountLocationOption[] {
  return COUNT_LOCATIONS[warehouseCode] ?? COUNT_LOCATIONS.GYE;
}

export function getCountVariants(warehouseCode: string): CountVariantScope[] {
  return COUNT_VARIANTS[warehouseCode] ?? COUNT_VARIANTS.GYE;
}

export function getZoneDescription(zone: string): string | null {
  for (const zones of Object.values(COUNT_ZONES)) {
    const match = zones.find((candidate) => candidate.name === zone);
    if (match) {
      return match.description;
    }
  }
  return null;
}

export const COUNT_RECORD_POOL: CountRecordTemplate[] = [
  {
    variantId: 'var-adahia-gris',
    name: 'ADAHIA GRIS',
    sku: 'WR211-G',
    expected: 50,
  },
  {
    variantId: 'var-adriana-beige',
    name: 'ADRIANA BEIGE',
    sku: 'WR305-B',
    expected: 12,
  },
  {
    variantId: 'var-adahia-negro',
    name: 'ADAHIA NEGRO',
    sku: 'WR211-BLACK',
    expected: 2,
  },
  {
    variantId: 'var-alessia-gris',
    name: 'ALESSIA GRIS',
    sku: 'WR418-G',
    expected: 15,
  },
  {
    variantId: 'var-alma-beige',
    name: 'ALMA BEIGE',
    sku: 'WR529-B',
    expected: 18,
  },
  {
    variantId: 'var-adahia-blanco',
    name: 'ADAHIA BLANCO',
    sku: 'WR211-W',
    expected: 8,
  },
  {
    variantId: 'var-adahia-beige',
    name: 'ADAHIA BEIGE',
    sku: 'WR211B',
    expected: 5,
  },
  {
    variantId: 'var-milan-negra',
    name: 'MILAN NEGRA',
    sku: 'MIL-001-N',
    expected: 6,
  },
  {
    variantId: 'var-milan-blanca',
    name: 'MILAN BLANCA',
    sku: 'MIL-001-B',
    expected: 3,
  },
  {
    variantId: 'var-alessia-beige',
    name: 'ALESSIA BEIGE',
    sku: 'WR418-B',
    expected: 7,
  },
  {
    variantId: 'var-alma-gris',
    name: 'ALMA GRIS',
    sku: 'WR529-G',
    expected: 4,
  },
  {
    variantId: 'var-adriana-gris',
    name: 'ADRIANA GRIS',
    sku: 'WR305-G',
    expected: 9,
  },
];

export function getLocationRecordTemplates(
  warehouseCode: string,
  locationCode: string
): CountRecordTemplate[] {
  const location = getCountLocations(warehouseCode).find(
    (candidate) => candidate.code === locationCode
  );
  const total = location?.variants ?? 0;
  if (warehouseCode === 'GYE' && locationCode === 'A01-R01-N02') {
    return COUNT_RECORD_POOL.slice(0, 6);
  }
  return COUNT_RECORD_POOL.slice(0, total);
}

export const COUNT_FINDING_PRODUCTS: CountRecordTemplate[] = Array.from(
  new Map(
    COUNT_RECORD_POOL.map((record) => [record.sku, record])
  ).values()
);

export interface CountExistingMovement {
  id: string;
  code: string;
  type: string;
  status: 'SYNCHRONIZED';
  productName: string;
  sku: string;
  locationCode: string;
  zone: string;
  warehouseCity: string;
  warehouseCode: string;
  date: string;
  time: string;
  quantity: number;
  registeredBy: string;
}

export const COUNT_EXISTING_MOVEMENTS: CountExistingMovement[] = [
  {
    id: 'MOV-0087',
    code: 'MOV-0087',
    type: 'Salida de inventario',
    status: 'SYNCHRONIZED',
    productName: 'ADAHIA GRIS',
    sku: 'WR211-G',
    locationCode: 'A01-R01-N02',
    zone: 'Zona A',
    warehouseCity: 'Guayaquil',
    warehouseCode: 'GYE',
    date: '2026-12-12',
    time: '09:15',
    quantity: -2,
    registeredBy: 'Carlos Vera',
  },
];

