'use client';

import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { usePermission } from '@/hooks/usePermission';
import { useUpdateVariantContificoMapping } from '../../../hooks/useUpdateVariantContificoMapping';
import { useSyncContificoVariant } from '../../../hooks/useSyncContificoVariant';
import { ContificoMappingDialog } from './ContificoMappingDialog';
import { FormField } from '../FormField';

interface ContificoMappingFieldProps {
  productId: string;
  variantId: string;
  sku: string;
  variantName: string;
  initialContificoId?: string | null;
  initialContificoSku?: string | null;
  initialContificoMappingLocked?: boolean;
  isBusy?: boolean;
}

export function ContificoMappingField({
  productId,
  variantId,
  sku,
  variantName,
  initialContificoId = null,
  initialContificoSku = null,
  initialContificoMappingLocked = false,
  isBusy = false,
}: ContificoMappingFieldProps) {
  const { can } = usePermission();
  const canEdit = can('products.update');
  const [contificoId, setContificoId] = useState<string | null>(initialContificoId);
  const [contificoSku, setContificoSku] = useState<string | null>(initialContificoSku);
  const [mappingLocked, setMappingLocked] = useState(initialContificoMappingLocked);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setContificoId(initialContificoId);
    setContificoSku(initialContificoSku);
    setMappingLocked(initialContificoMappingLocked);
  }, [initialContificoId, initialContificoSku, initialContificoMappingLocked]);

  const updateMapping = useUpdateVariantContificoMapping(productId);
  const syncContifico = useSyncContificoVariant(productId);
  const isDisabled =
    isBusy || updateMapping.isPending || syncContifico.isPending;
  const isMapped = Boolean(contificoId || contificoSku);
  const syncSku = contificoSku ?? sku;

  const clear = async () => {
    const response = await updateMapping
      .mutateAsync({
        variantId,
        payload: {
          contificoId: null,
          contificoSku: null,
          contificoMappingLocked: true,
        },
      })
      .catch(() => null);
    if (!response) {
      return;
    }
    setContificoId(null);
    setContificoSku(null);
    setMappingLocked(true);
    toast.success('Mapeo de Contífico quitado');
  };

  const restoreAuto = async () => {
    const response = await updateMapping
      .mutateAsync({
        variantId,
        payload: {
          contificoId: null,
          contificoSku: null,
          contificoMappingLocked: false,
        },
      })
      .catch(() => null);
    if (!response) {
      return;
    }
    setContificoId(null);
    setContificoSku(null);
    setMappingLocked(false);
    toast.success(
      'Sync automático restaurado. La próxima corrida de Contifico podrá mapear la variante.'
    );
  };

  return (
    <>
      <FormField label="Catálogo Contífico" className="sm:col-span-2">
        <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3 dark:border-sky-900/60 dark:bg-sky-950/20">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                  {isMapped
                    ? mappingLocked
                      ? 'Mapeado (manual)'
                      : 'Mapeado'
                    : mappingLocked
                      ? 'Sin mapear (manual)'
                      : 'Sin mapear'}
                </span>
                {contificoSku ? (
                  <span className="truncate font-mono text-xs text-gray-700 dark:text-slate-300">
                    {contificoSku}
                  </span>
                ) : (
                  <span className="text-xs text-gray-500 dark:text-slate-400">
                    Cada variante es un producto plano en Contífico
                  </span>
                )}
                {contificoId && (
                  <span className="truncate text-[11px] text-gray-400 dark:text-slate-500">
                    ID {contificoId}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                Variante {variantName || '(sin nombre)'} · SKU {sku || '(sin SKU)'}
              </p>
            </div>

            {canEdit ? (
              <div className="flex shrink-0 flex-wrap items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPickerOpen(true)}
                  disabled={isDisabled}
                  className="gap-1.5 border-sky-200 bg-white text-sky-700 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300"
                >
                  <Search className="h-3.5 w-3.5" />
                  {isMapped ? 'Cambiar' : 'Sincronizar con Contífico'}
                </Button>
                {isMapped && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => syncContifico.mutate(syncSku)}
                    disabled={isDisabled || !syncSku}
                    title="Traer precio, stock y especificaciones actuales desde Contífico"
                    className="gap-1.5 border-sky-200 bg-white text-sky-700 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300"
                  >
                    {syncContifico.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Actualizar stock
                  </Button>
                )}
                {isMapped && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clear}
                    disabled={isDisabled}
                    className="gap-1 text-gray-500 hover:text-red-600 dark:text-slate-400"
                  >
                    <X className="h-3.5 w-3.5" />
                    Quitar mapeo
                  </Button>
                )}
                {mappingLocked && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={restoreAuto}
                    disabled={isDisabled}
                    className="gap-1 text-gray-500 hover:text-sky-700 dark:text-slate-400"
                  >
                    Restaurar sync automático
                  </Button>
                )}
              </div>
            ) : null}
          </div>

          {!isMapped && mappingLocked && (
            <p className="mt-2 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Sin mapeo manual: el sync de Contifico no volverá a enlazar esta variante
              hasta que restaures el modo automático.
            </p>
          )}
        </div>
      </FormField>

      <ContificoMappingDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        productId={productId}
        variantId={variantId}
        variantName={variantName}
        sku={sku}
        selectedContificoSku={contificoSku}
      />
    </>
  );
}
