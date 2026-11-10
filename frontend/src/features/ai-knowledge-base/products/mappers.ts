import { formatLastUpdate } from '@/lib/formatters';
import type { Product, ProductDto, ProductStatus } from './types/product.types';

const VALIDATION_TO_STATUS: Record<ProductDto['validation'], ProductStatus> = {
  APROBADO: 'approved',
  PENDIENTE: 'pending',
  REQUIERE_CORRECCION: 'needsCorrection',
  SIN_PRECIO: 'noPrice',
};

export function mapProductDtoToUi(dto: ProductDto): Product {
  const visibleVariantCount = dto.variants
    ? dto.variants.filter((variant) => variant.estadoId !== 3).length
    : dto.variantCount;
  return {
    id: dto.id,
    name: dto.name,
    sku: dto.sku,
    line: dto.line ?? dto.category ?? '',
    categoryId: dto.categoryId,
    subcategoryId: dto.subcategoryId,
    thumbnailUrl: dto.thumbnailUrl,
    isActive: dto.isActive,
    estadoId: dto.estadoId,
    variants: {
      count: visibleVariantCount,
      ...(dto.primaryColor ? { label: dto.primaryColor } : {}),
    },
    variantDetails: dto.variants ?? [],
    price: dto.price,
    priceFrom: dto.priceFrom,
    status: VALIDATION_TO_STATUS[dto.validation],
    syncStatus: dto.syncStatus === 'SINCRONIZADO' ? 'synced' : 'notSynced',
    lastUpdate: { label: formatLastUpdate(dto.updatedAt) },
  };
}
