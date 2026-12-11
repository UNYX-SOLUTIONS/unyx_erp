// frontend/src/features/warehouse/transfers/utils/transfer-catalog.ts

import type { TransferWarehouse } from '../types/transfer.types';

export const UIO: TransferWarehouse = {
  code: 'UIO',
  city: 'Quito',
  name: 'Quito',
  responsible: 'Luis Torres',
};

export const GYE: TransferWarehouse = {
  code: 'GYE',
  city: 'Guayaquil',
  name: 'Guayaquil',
  responsible: 'Carlos Vera',
};

export const CUE: TransferWarehouse = {
  code: 'CUE',
  city: 'Cuenca',
  name: 'Cuenca',
  responsible: 'Andrea Rivera',
};

export const TRANSFER_WAREHOUSES = [UIO, GYE, CUE];

export interface TransferCatalogVariant {
  id: string;
  name: string;
  sku: string;
  originLocation: string;
  stockByWarehouse: Record<string, number>;
}

export interface TransferCatalogProduct {
  id: string;
  name: string;
  variants: TransferCatalogVariant[];
}

export const TRANSFER_CATALOG: TransferCatalogProduct[] = [
  {
    id: 'prod-adahia',
    name: 'Silla ADAHIA',
    variants: [
      {
        id: 'var-adahia-beige',
        name: 'ADAHIA BEIGE',
        sku: 'WR211B',
        originLocation: 'A01-R02-N01',
        stockByWarehouse: { UIO: 8, GYE: 12, CUE: 2 },
      },
      {
        id: 'var-adahia-gris',
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        originLocation: 'A01-R02-N01',
        stockByWarehouse: { UIO: 30, GYE: 65, CUE: 8 },
      },
      {
        id: 'var-adahia-negro',
        name: 'ADAHIA NEGRO',
        sku: 'WR211-BLACK',
        originLocation: 'A01-R03-N01',
        stockByWarehouse: { UIO: 10, GYE: 24, CUE: 4 },
      },
      {
        id: 'var-adahia-blanco',
        name: 'ADAHIA BLANCO',
        sku: 'WR211-W',
        originLocation: 'A01-R03-N02',
        stockByWarehouse: { UIO: 0, GYE: 0, CUE: 0 },
      },
    ],
  },
  {
    id: 'prod-adriana',
    name: 'Silla ADRIANA',
    variants: [
      {
        id: 'var-adriana-beige',
        name: 'ADRIANA BEIGE',
        sku: 'WR305-B',
        originLocation: 'A02-R01-N02',
        stockByWarehouse: { UIO: 20, GYE: 10, CUE: 5 },
      },
    ],
  },
  {
    id: 'prod-milan',
    name: 'Silla MILAN',
    variants: [
      {
        id: 'var-milan-negra',
        name: 'MILAN NEGRA',
        sku: 'MIL-001-N',
        originLocation: 'A02-R02-N01',
        stockByWarehouse: { UIO: 6, GYE: 3, CUE: 1 },
      },
      {
        id: 'var-milan-blanca',
        name: 'MILAN BLANCA',
        sku: 'MIL-001-B',
        originLocation: 'A02-R02-N02',
        stockByWarehouse: { UIO: 4, GYE: 2, CUE: 0 },
      },
    ],
  },
];

export function findCatalogVariant(
  variantId: string
): { product: TransferCatalogProduct; variant: TransferCatalogVariant } | null {
  for (const product of TRANSFER_CATALOG) {
    const variant = product.variants.find(
      (candidate) => candidate.id === variantId
    );
    if (variant) {
      return { product, variant };
    }
  }
  return null;
}
