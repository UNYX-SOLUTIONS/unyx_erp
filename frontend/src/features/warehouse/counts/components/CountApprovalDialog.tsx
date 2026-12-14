// frontend/src/features/warehouse/counts/components/CountApprovalDialog.tsx

'use client';

import { useEffect, useState } from 'react';
import { ClipboardCheck, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import type { InventoryCount } from '../types/inventory-count.types';
import {
  recordDifference,
  signedUnits,
  summarizeResolutions,
} from '../utils/count-resolution';

interface Props {
  count: InventoryCount;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (observations: string) => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function CountApprovalDialog({
  count,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  const [observations, setObservations] = useState('');
  useEffect(() => {
    if (open) {
      setObservations('');
    }
  }, [open]);
  const locations = count.locations;  const records = locations.flatMap((location) => location.records);
  const summary = summarizeResolutions(records);
  const completedLocations = locations.filter(
    (location) =>
      location.records.length > 0 &&
      location.records.every((record) => record.counted !== null)
  ).length;

  const adjustments = locations.flatMap((location) =>
    location.records
      .filter(
        (record) =>
          record.resolution?.type === 'ADJUSTMENT' &&
          recordDifference(record) !== null &&
          recordDifference(record) !== 0
      )
      .map((record) => ({
        record,
        locationCode: location.code,
        difference: recordDifference(record) ?? 0,
      }))
  );
  const conciliated = locations.flatMap((location) =>
    location.records
      .filter((record) => record.resolution?.type === 'RECONCILE')
      .map((record) => ({ record, locationCode: location.code }))
  );
  const adjustmentLocation = adjustments[0]?.locationCode;
  const netUnits = summary.positiveUnits - summary.negativeUnits;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <ClipboardCheck className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">
              Aprobar conteo de inventario
            </DialogTitle>
            <DialogDescription className="text-xs">
              Conteo #{count.code}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
          <p className="text-xs text-gray-700 dark:text-slate-300">
            ¿Está seguro de aprobar el conteo y ejecutar los ajustes de
            inventario correspondientes?
          </p>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2.5 text-[10px] dark:border-slate-700 dark:bg-slate-800/40">
            <div>
              <p className="text-gray-400 dark:text-slate-500">Bodega</p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {count.warehouse.city} — {count.warehouse.code}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Responsable del conteo
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {count.responsible}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Registros verificados
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {numberFormatter.format(count.countedRecords)} de{' '}
                {numberFormatter.format(count.estimatedRecords)}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Diferencias resueltas
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {summary.resolvedDifferences} de {summary.withDifference}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Ubicaciones verificadas
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {completedLocations} de {locations.length}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Recontos pendientes
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {summary.pendingRecounts}
              </p>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Ajustes de inventario a ejecutar
              {adjustmentLocation ? ` · ${adjustmentLocation}` : ''}
            </p>
            {adjustments.length === 0 ? (
              <p className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-3 text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-400">
                No hay ajustes de inventario pendientes de ejecución.
              </p>
            ) : (
              <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                <table className="w-full text-[10px]">
                  <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">
                        Producto
                      </th>
                      <th className="px-3 py-2 text-right font-medium">
                        Existencia actual
                      </th>
                      <th className="px-3 py-2 text-right font-medium">
                        Ajuste
                      </th>
                      <th className="px-3 py-2 text-right font-medium">
                        Existencia resultante
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {adjustments.map(({ record, difference }) => (
                      <tr
                        key={record.id}
                        className="border-t border-gray-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2">
                          <p className="font-medium text-gray-800 dark:text-slate-200">
                            {record.name} — {record.sku}
                          </p>
                          {record.isFinding && (
                            <span className="mt-0.5 inline-flex rounded border border-amber-200 bg-amber-50 px-1 py-0.5 text-[8px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                              Hallazgo
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-700 dark:text-slate-300">
                          {numberFormatter.format(record.expected)}
                        </td>
                        <td
                          className={cnAdjustment(difference)}
                        >
                          {signedUnits(difference)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-gray-800 dark:text-slate-200">
                          {numberFormatter.format(record.counted ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-1.5 text-[9px] text-gray-500 dark:text-slate-400">
              Las cantidades corresponden a la ubicación{' '}
              {adjustmentLocation ?? '—'} y se validarán antes de ejecutar los
              ajustes.
            </p>
          </div>

          <div className="rounded-md border border-gray-200 px-3 py-2 text-[10px] dark:border-slate-700">
            <div className="flex justify-between gap-3">
              <span className="text-gray-500 dark:text-slate-400">
                Ajustes positivos
              </span>
              <span className="font-medium text-emerald-600 dark:text-emerald-300">
                +{summary.positiveUnits} unidades
              </span>
            </div>
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-gray-500 dark:text-slate-400">
                Ajustes negativos
              </span>
              <span className="font-medium text-red-600 dark:text-red-400">
                -{summary.negativeUnits} unidades
              </span>
            </div>
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-gray-500 dark:text-slate-400">
                Variación neta de unidades
              </span>
              <span className="font-semibold text-gray-800 dark:text-slate-200">
                {signedUnits(netUnits)} unidades
              </span>
            </div>
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-gray-500 dark:text-slate-400">
                Registros de ajuste
              </span>
              <span className="text-gray-700 dark:text-slate-300">
                {adjustments.length}
              </span>
            </div>
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-gray-500 dark:text-slate-400">
                Sincronización prevista
              </span>
              <span className="text-gray-700 dark:text-slate-300">
                ERP + Contifico
              </span>
            </div>
          </div>

          {conciliated.map(({ record, locationCode }) => (
            <div
              key={`${record.id}-conciliation`}
              className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[10px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <p className="font-semibold">
                  Movimiento previamente conciliado
                </p>
                <p className="mt-0.5">
                  {record.name} — {record.sku} · Referencia:{' '}
                  {record.resolution?.movementReference} · Cantidad conciliada:{' '}
                  {signedUnits(recordDifference(record) ?? 0)} unidades
                </p>
                <p className="mt-0.5 text-emerald-700/80 dark:text-emerald-300/80">
                  Este movimiento ya fue registrado y no generará un nuevo
                  ajuste de inventario. Ubicación {locationCode}.
                </p>
              </div>
            </div>
          ))}

          <div>
            <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Observaciones de aprobación
            </p>
            <Textarea
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              placeholder="Agregar observaciones sobre la aprobación..."
              rows={2}
              className="text-xs"
              maxLength={500}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => onConfirm(observations)}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Aprobar y ejecutar ajustes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function cnAdjustment(difference: number): string {
  return difference < 0
    ? 'px-3 py-2 text-right font-medium text-red-600 dark:text-red-400'
    : 'px-3 py-2 text-right font-medium text-emerald-600 dark:text-emerald-300';
}
