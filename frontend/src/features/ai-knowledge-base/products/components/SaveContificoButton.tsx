'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePermission } from '@/hooks/usePermission';
import { getApiErrorMessage } from '@/lib/utils';
import { pushContificoBatch } from '../api/contifico.api';

const BATCH_SIZE = 50;

export function SaveContificoButton() {
  const { can } = usePermission();
  const canUpdate = can('products.update');
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ processed: 0, total: 0 });

  if (!canUpdate) {
    return null;
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['products'] });
    void queryClient.invalidateQueries({ queryKey: ['product'] });
    void queryClient.invalidateQueries({ queryKey: ['external-health'] });
  };

  const pushAll = async () => {
    setOpen(false);
    setRunning(true);
    setProgress({ processed: 0, total: 0 });
    let cursor: number | undefined;
    let processed = 0;
    let updated = 0;
    let failed = 0;
    let total = 0;
    let firstWarning: string | null = null;

    try {
      do {
        const response = await pushContificoBatch({
          cursor,
          limit: BATCH_SIZE,
        });
        const result = response.data;
        total = result.total;
        processed += result.processed;
        updated += result.updated;
        failed += result.failed;
        firstWarning ??= result.warnings[0] ?? null;
        cursor = result.nextCursor ?? undefined;
        setProgress({ processed, total });
      } while (cursor);

      invalidate();
      const warningDetail = firstWarning
        ? ` Primer error: ${firstWarning.slice(0, 220)}`
        : '';
      if (total === 0) {
        toast.warning('No hay variantes mapeadas a Contífico para guardar.');
      } else if (failed > 0 || updated === 0) {
        toast.warning(
          `Guardado en Contífico: ${updated} actualizadas, ${failed} con error.${warningDetail}`
        );
      } else {
        toast.success(
          `Guardado en Contífico: ${updated} variante${
            updated === 1 ? '' : 's'
          }.`
        );
      }
    } catch (error) {
      invalidate();
      toast.error(
        getApiErrorMessage(
          error,
          `No se pudo completar el guardado en Contífico (${processed} procesadas).`
        )
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={running}
        title="Envía nombre, descripción de Contífico, precio, IVA y categoría de todas las variantes mapeadas. No envía stock ni cambia el estado activo/inactivo."
        className="gap-1.5 border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:bg-slate-900 dark:text-emerald-300"
      >
        {running ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
        {running
          ? `Guardando ${progress.processed}/${progress.total || '...'}`
          : 'Guardar en Contífico'}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Guardar cambios en Contífico</DialogTitle>
            <DialogDescription>
              Se enviarán nombre, descripción de Contífico, precio, IVA y
              categoría de todas las variantes mapeadas. No se envía stock y no
              se cambia el estado activo/inactivo en Contífico. Puede tardar
              varios minutos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void pushAll()}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Save className="mr-2 h-4 w-4" />
              Guardar todo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
