// frontend/src/features/warehouse/counts/components/ResolveDifferenceDialog.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Info,
  Link2,
  Package,
  Paperclip,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { useInventoryProducts } from '@/features/warehouse/inventory/hooks/useInventoryData';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type {
  CountLocationScope,
  CountRecord,
  CountResolutionInput,
  CountResolutionType,
  InventoryCount,
} from '../types/inventory-count.types';
import {
  COUNT_EXISTING_MOVEMENTS,
  COUNT_RESPONSIBLES,
  getCountLocations,
  type CountExistingMovement,
} from '../utils/count-catalog';
import {
  recordDifference,
  signedUnits,
} from '../utils/count-resolution';

interface Props {
  count: InventoryCount;
  location: CountLocationScope | null;
  record: CountRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (recordId: string, resolution: CountResolutionInput) => void;
}

const RESOLUTION_OPTIONS: Array<{
  value: CountResolutionType;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    value: 'ADJUSTMENT',
    label: 'Ajuste de inventario',
    description: 'Regularizar las existencias según el conteo físico.',
    icon: SlidersHorizontal,
  },
  {
    value: 'RELOCATION',
    label: 'Reubicación de unidades',
    description: 'Conciliar unidades encontradas en otra ubicación.',
    icon: ArrowLeftRight,
  },
  {
    value: 'RECOUNT',
    label: 'Solicitar reconteo',
    description: 'Verificar nuevamente las cantidades físicas.',
    icon: RotateCcw,
  },
  {
    value: 'RECONCILE',
    label: 'Conciliar movimiento existente',
    description:
      'Relacionar la diferencia con un movimiento de inventario previamente registrado.',
    icon: Link2,
  },
];

const numberFormatter = new Intl.NumberFormat('es-EC');

function formatDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
}

export function ResolveDifferenceDialog({
  count,
  location,
  record,
  open,
  onOpenChange,
  onSubmit,
}: Props) {
  const [type, setType] = useState<CountResolutionType>('ADJUSTMENT');
  const [justification, setJustification] = useState('');
  const [evidenceName, setEvidenceName] = useState<string | null>(null);
  const [relocationOrigin, setRelocationOrigin] = useState('');
  const [recountAssignee, setRecountAssignee] = useState(count.responsible);
  const [movementSearch, setMovementSearch] = useState('');
  const [selectedMovement, setSelectedMovement] =
    useState<CountExistingMovement | null>(null);
  const inventoryProductsQuery = useInventoryProducts();
  const imageBySku = useMemo(() => {
    const map = new Map<string, string>();
    for (const product of inventoryProductsQuery.data ?? []) {
      for (const variant of product.variants) {
        const src = variant.imageUrl ?? product.imageUrl;
        if (src) {
          map.set(variant.sku.toUpperCase(), src);
        }
      }
    }
    return map;
  }, [inventoryProductsQuery.data]);

  useEffect(() => {
    if (open) {
      setType('ADJUSTMENT');
      setJustification('');
      setEvidenceName(null);
      setRelocationOrigin('');
      setRecountAssignee(count.responsible);
      setMovementSearch('');
      setSelectedMovement(null);
    }
  }, [open, count.responsible]);

  const difference = record ? recordDifference(record) : null;
  const absoluteDifference = Math.abs(difference ?? 0);
  const adjustmentType = (difference ?? 0) >= 0 ? 'Positivo' : 'Negativo';

  const relocationOptions = useMemo(
    () =>
      getCountLocations(count.warehouse.code).filter(
        (candidate) => candidate.code !== location?.code
      ),
    [count.warehouse.code, location?.code]
  );

  const compatibleMovements = useMemo(() => {
    if (!record || !location || difference === null) {
      return [];
    }
    return COUNT_EXISTING_MOVEMENTS.filter(
      (movement) =>
        movement.sku === record.sku &&
        movement.locationCode === location.code &&
        Math.abs(movement.quantity) === Math.abs(difference) &&
        Math.sign(movement.quantity) === Math.sign(difference)
    );
  }, [difference, location, record]);

  const movementResults = useMemo(() => {
    const query = movementSearch.trim().toLowerCase();
    if (!query) {
      return compatibleMovements;
    }
    return compatibleMovements.filter((movement) =>
      `${movement.code} ${movement.type} ${movement.productName}`
        .toLowerCase()
        .includes(query)
    );
  }, [compatibleMovements, movementSearch]);

  const canSubmit =
    Boolean(record) &&
    (type === 'ADJUSTMENT'
      ? justification.trim().length > 0
      : type === 'RELOCATION'
        ? relocationOrigin.length > 0 && justification.trim().length > 0
        : type === 'RECOUNT'
          ? justification.trim().length > 0
          : Boolean(selectedMovement));

  const submitLabel =
    type === 'RECOUNT' ? 'Solicitar reconteo' : 'Guardar resolución';

  const handleSubmit = () => {
    if (!record || !canSubmit) {
      return;
    }
    onSubmit(record.id, {
      type,
      quantity: Math.max(1, absoluteDifference),
      justification: justification.trim(),
      evidenceName,
      destinationLocation:
        type === 'RELOCATION' ? relocationOrigin : null,
      recountAssignee: type === 'RECOUNT' ? recountAssignee : null,
      movementReference:
        type === 'RECONCILE' ? (selectedMovement?.code ?? null) : null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base">Resolver diferencia</DialogTitle>
          <DialogDescription className="text-xs">
            Conteo #{count.code}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
          <div className="rounded-md border border-gray-200 bg-gray-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ProductThumbnail
                  src={
                    record?.imageUrl ??
                    (record?.sku ? imageBySku.get(record.sku.toUpperCase()) : null) ??
                    null
                  }
                  alt={record?.name ?? 'Producto'}
                  size="sm"
                />
                <div>
                  <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                    {record?.name ?? '—'}
                  </p>
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    {record?.sku ?? ''}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 text-right text-[10px]">
                <div>
                  <p className="text-gray-400 dark:text-slate-500">Bodega</p>
                  <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                    {count.warehouse.city} — {count.warehouse.code}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400 dark:text-slate-500">
                    Ubicación
                  </p>
                  <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                    {location?.code ?? '—'}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-3 border-t border-gray-200 pt-3 text-[10px] dark:border-slate-700">
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Cantidad esperada
                </p>
                <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                  {numberFormatter.format(record?.expected ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Cantidad física
                </p>
                <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                  {record?.counted === null || record?.counted === undefined
                    ? '—'
                    : numberFormatter.format(record.counted)}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Diferencia</p>
                <p
                  className={cn(
                    'mt-0.5 text-sm font-semibold',
                    (difference ?? 0) < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-300'
                  )}
                >
                  {difference === null
                    ? '—'
                    : signedUnits(difference)}
                </p>
              </div>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Tipo de resolución
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {RESOLUTION_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = type === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setType(option.value)}
                    className={cn(
                      'flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors',
                      selected
                        ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500 dark:border-blue-500 dark:bg-blue-500/10'
                        : 'border-gray-200 hover:border-gray-300 dark:border-slate-700 dark:hover:border-slate-600'
                    )}
                  >
                    <Icon
                      className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        selected
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-gray-400 dark:text-slate-500'
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-gray-900 dark:text-slate-100">
                        {option.label}
                      </p>
                      <p className="mt-0.5 text-[9px] leading-snug text-gray-500 dark:text-slate-400">
                        {option.description}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border-2',
                        selected
                          ? 'border-blue-600 bg-blue-600'
                          : 'border-gray-300 dark:border-slate-600'
                      )}
                    >
                      {selected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {type === 'ADJUSTMENT' && (
            <>
              <div className="rounded-md border border-gray-200 px-3 py-2 text-[10px] dark:border-slate-700">
                {[
                  {
                    label: 'Tipo de ajuste',
                    value: (
                      <span
                        className={cn(
                          'font-medium',
                          (difference ?? 0) < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-300'
                        )}
                      >
                        {adjustmentType}
                      </span>
                    ),
                  },
                  {
                    label: 'Cantidad a ajustar',
                    value: `${absoluteDifference} unidades`,
                  },
                  {
                    label: 'Existencia actual registrada en la ubicación',
                    value: numberFormatter.format(record?.expected ?? 0),
                  },
                  {
                    label: 'Existencia resultante en la ubicación',
                    value: numberFormatter.format(record?.counted ?? 0),
                  },
                  {
                    label: 'Sincronización prevista',
                    value: 'ERP + Contifico',
                  },
                ].map((row) => (
                  <div key={row.label} className="flex justify-between gap-3 py-0.5">
                    <span className="text-gray-500 dark:text-slate-400">
                      {row.label}
                    </span>
                    <span className="text-right text-gray-700 dark:text-slate-300">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              <div>
                <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Justificación de la resolución
                  <span className="ml-0.5 text-red-500">*</span>
                </p>
                <Textarea
                  value={justification}
                  onChange={(event) => setJustification(event.target.value)}
                  placeholder="Indicar el motivo de la resolución..."
                  rows={2}
                  className="text-xs"
                  maxLength={500}
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                <Paperclip className="h-3 w-3" />
                {evidenceName ?? 'Adjuntar evidencia fotográfica (opcional)'}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  className="hidden"
                  onChange={(event) => {
                    setEvidenceName(event.target.files?.[0]?.name ?? null);
                    event.target.value = '';
                  }}
                />
              </label>
            </>
          )}

          {type === 'RELOCATION' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                    Ubicación donde se encontraron las unidades
                    <span className="ml-0.5 text-red-500">*</span>
                  </p>
                  <select
                    value={relocationOrigin}
                    onChange={(event) =>
                      setRelocationOrigin(event.target.value)
                    }
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Seleccionar ubicación</option>
                    {relocationOptions.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.code} · {option.zone}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                    Ubicación de destino
                  </p>
                  <Input
                    readOnly
                    value={location?.code ?? ''}
                    className="h-9 bg-gray-50 text-xs dark:bg-slate-800/60"
                  />
                </div>
              </div>
              <div>
                <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Cantidad a reubicar
                </p>
                <Input
                  readOnly
                  value={absoluteDifference}
                  className="h-9 w-28 bg-gray-50 text-xs dark:bg-slate-800/60"
                />
              </div>
              <div>
                <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Justificación de la resolución
                  <span className="ml-0.5 text-red-500">*</span>
                </p>
                <Textarea
                  value={justification}
                  onChange={(event) => setJustification(event.target.value)}
                  placeholder="Indicar el motivo de la reubicación..."
                  rows={2}
                  className="text-xs"
                  maxLength={500}
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                <Paperclip className="h-3 w-3" />
                {evidenceName ?? 'Adjuntar evidencia fotográfica (opcional)'}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  className="hidden"
                  onChange={(event) => {
                    setEvidenceName(event.target.files?.[0]?.name ?? null);
                    event.target.value = '';
                  }}
                />
              </label>
            </>
          )}

          {type === 'RECOUNT' && (
            <>
              <div className="rounded-md border border-gray-200 px-3 py-2 text-[10px] dark:border-slate-700">
                <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <div>
                    <p className="text-gray-400 dark:text-slate-500">Alcance</p>
                    <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                      1 variante en 1 ubicación
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 dark:text-slate-500">
                      Responsable del reconteo
                    </p>
                    <select
                      value={recountAssignee}
                      onChange={(event) =>
                        setRecountAssignee(event.target.value)
                      }
                      className="mt-0.5 h-7 w-full rounded-md border border-gray-200 bg-white px-1.5 text-[10px] dark:border-slate-700 dark:bg-slate-900"
                    >
                      {COUNT_RESPONSIBLES.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <p className="text-gray-400 dark:text-slate-500">
                      Estado resultante del registro
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-300">
                      <Clock className="h-3 w-3" />
                      Pendiente de reconteo
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 dark:text-slate-500">
                      Ajustes de inventario
                    </p>
                    <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                      No se generan
                    </p>
                  </div>
                </div>
              </div>
              <div>
                <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Motivo del reconteo
                  <span className="ml-0.5 text-red-500">*</span>
                </p>
                <Textarea
                  value={justification}
                  onChange={(event) => setJustification(event.target.value)}
                  placeholder="Indicar por qué se requiere una nueva verificación física..."
                  rows={2}
                  className="text-xs"
                  maxLength={500}
                />
              </div>
            </>
          )}

          {type === 'RECONCILE' && (
            <>
              <div>
                <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Movimiento relacionado
                </p>
                {selectedMovement ? (
                  <div className="rounded-md border border-gray-200 px-3 py-2 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="rounded border border-gray-200 px-1.5 py-0.5 font-semibold text-gray-700 dark:border-slate-700 dark:text-slate-300">
                          {selectedMovement.code}
                        </span>
                        <span className="text-gray-500 dark:text-slate-400">
                          {selectedMovement.type}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Sincronizado
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMovement(null);
                          setMovementSearch('');
                        }}
                        className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Cambiar
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-gray-100 pt-2 text-[10px] dark:border-slate-800">
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Producto
                        </p>
                        <p className="font-medium text-gray-800 dark:text-slate-200">
                          {selectedMovement.productName} ·{' '}
                          {selectedMovement.sku}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Bodega
                        </p>
                        <p className="font-medium text-gray-800 dark:text-slate-200">
                          {selectedMovement.warehouseCity} —{' '}
                          {selectedMovement.warehouseCode}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Ubicación
                        </p>
                        <p className="font-medium text-gray-800 dark:text-slate-200">
                          {selectedMovement.locationCode}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Fecha
                        </p>
                        <p className="font-medium text-gray-800 dark:text-slate-200">
                          {formatDate(selectedMovement.date)},{' '}
                          {selectedMovement.time}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Cantidad
                        </p>
                        <p className="font-medium text-red-600 dark:text-red-400">
                          {signedUnits(selectedMovement.quantity)} unidades
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Registrado por
                        </p>
                        <p className="font-medium text-gray-800 dark:text-slate-200">
                          {selectedMovement.registeredBy}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                      <Input
                        value={movementSearch}
                        onChange={(event) =>
                          setMovementSearch(event.target.value)
                        }
                        placeholder="Buscar por código o referencia..."
                        className="h-9 pl-8 pr-8 text-xs"
                      />
                      {movementSearch && (
                        <button
                          type="button"
                          onClick={() => setMovementSearch('')}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div className="mt-2 space-y-1">
                      {movementResults.length === 0 ? (
                        <p className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-4 text-center text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-400">
                          No se encontraron movimientos compatibles con esta
                          diferencia.
                        </p>
                      ) : (
                        movementResults.map((movement) => (
                          <button
                            key={movement.id}
                            type="button"
                            onClick={() => setSelectedMovement(movement)}
                            className="flex w-full items-center justify-between gap-2 rounded-md border border-gray-200 px-3 py-2 text-left text-[10px] hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-800/60"
                          >
                            <div>
                              <p className="font-semibold text-gray-800 dark:text-slate-200">
                                {movement.code} · {movement.type}
                              </p>
                              <p className="text-gray-500 dark:text-slate-400">
                                {movement.productName} ·{' '}
                                {signedUnits(movement.quantity)} unidades
                              </p>
                            </div>
                            <span className="text-blue-600 dark:text-blue-400">
                              Seleccionar
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
              <div>
                <p className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Resultado de la conciliación
                </p>
                <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  La diferencia se conciliará con el movimiento seleccionado y
                  no generará un nuevo ajuste de inventario.
                </p>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
