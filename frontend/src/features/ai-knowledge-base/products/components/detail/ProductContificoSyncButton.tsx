'use client';

import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePermission } from '@/hooks/usePermission';
import type { ProductDto } from '../../types/product.types';
import { useSyncContificoVariants } from '../../hooks/useSyncContificoVariant';

export function ProductContificoSyncButton({
  product,
}: {
  product: ProductDto;
}) {
  const { can } = usePermission();
  const canEdit = can('products.update');
  const sync = useSyncContificoVariants(product.id);

  const skus = Array.from(
    new Set(
      (product.variants ?? [])
        .map((variant) => variant.contificoSku?.trim() || variant.sku?.trim())
        .filter((value): value is string => Boolean(value))
    )
  );

  if (!canEdit || skus.length === 0) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => sync.mutate(skus)}
      disabled={sync.isPending}
      title={`Sincroniza precio, stock y especificaciones de ${skus.length} variante${
        skus.length === 1 ? '' : 's'
      } mapeada${skus.length === 1 ? '' : 's'} a Contífico`}
      className="gap-1.5 border-sky-200 bg-white text-sky-700 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300"
    >
      {sync.isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5" />
      )}
      Actualizar Contífico
      <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
        {skus.length}
      </span>
    </Button>
  );
}
