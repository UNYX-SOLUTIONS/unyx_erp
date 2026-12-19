// frontend/src/features/warehouse/counts/components/CountExecutionPanel.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MoreVertical,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { useInventoryProducts } from '@/features/warehouse/inventory/hooks/useInventoryData';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type {
  CountLocationScope,
  CountRecord,
  InventoryCount,
} from '../types/inventory-count.types';
import {
  isDifferenceRecord,
  isRecordResolved,
  recordDifference,
  signedUnits,
  summarizeResolutions,
} from '../utils/count-resolution';

interface Props {
  count: InventoryCount;
  selectedLocationCode: string;
  onSelectLocation: (code: string) => void;
  onRegisterFinding: () => void;
  onUpdateRecord: (
    locationCode: string,
    recordId: string,
    counted: number | null
  ) => void;
  onResolveRecord: (recordId: string) => void;
}

type ExecutionFilter = 'ALL' | 'PENDING' | 'COUNTED';
type ReviewFilter =
  | 'ALL'
  | 'MATCH'
  | 'DIFF'
  | 'RESOLVED'
  | 'PENDING'
  | 'FINDING';

const numberFormatter = new Intl.NumberFormat('es-EC');

function countedInLocation(location: CountLocationScope): number {
  return location.records.filter((record) => record.counted !== null).length;
}

function differencesInLocation(location: CountLocationScope): number {
  return location.records.filter(
    (record) => record.counted !== null && record.counted !== record.expected
  ).length;
}

function locationMeta(
  location: CountLocationScope,
  status: InventoryCount['status']
) {
  const total = location.records.length;
  const counted = countedInLocation(location);
  if (status === 'COMPLETED') {
    const differences = differencesInLocation(location);
    return differences > 0
      ? {
          label: `${differences} diferencia${
            differences === 1 ? '' : 's'
          } resueltas`,
          tone: 'emerald' as const,
          icon: ShieldCheck,
          percentage: 100,
        }
      : {
          label: 'Sin diferencias',
          tone: 'emerald' as const,
          icon: ShieldCheck,
          percentage: 100,
        };
  }
  if (status === 'REVIEW') {
    const differences = differencesInLocation(location);
    if (differences > 0) {
      return {
        label: `${differences} diferencia${differences === 1 ? '' : 's'}`,
        tone: 'amber' as const,
        icon: AlertTriangle,
        percentage: 100,
      };
    }
    return {
      label: 'Sin diferencias',
      tone: 'emerald' as const,
      icon: ShieldCheck,
      percentage: 100,
    };
  }
  if (total > 0 && counted === total) {
    return {
      label: 'Completada',
      tone: 'emerald' as const,
      icon: CheckCircle2,
      percentage: 100,
    };
  }
  if (counted > 0) {
    return {
      label: 'En conteo',
      tone: 'blue' as const,
      icon: RefreshCw,
      percentage: total > 0 ? Math.round((counted / total) * 100) : 0,
    };
  }
  return {
    label: 'Pendiente',
    tone: 'gray' as const,
    icon: Clock,
    percentage: 0,
  };
}

function ProductCell({
  record,
  imageSrc,
}: {
  record: CountRecord;
  imageSrc: string | null;
}) {
  return (
    <div className="flex items-center gap-2">
      <ProductThumbnail src={imageSrc} alt={record.name} size="xs" />
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-gray-900 dark:text-slate-100">
          {record.name}
        </p>
        <p className="text-[9px] text-gray-500 dark:text-slate-400">
          {record.sku}
        </p>
        {record.isFinding && (
          <span className="mt-0.5 inline-flex rounded border border-amber-200 bg-amber-50 px-1 py-0.5 text-[8px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            Hallazgo
          </span>
        )}
      </div>
    </div>
  );
}

export function CountExecutionPanel({
  count,
  selectedLocationCode,
  onSelectLocation,
  onRegisterFinding,
  onUpdateRecord,
  onResolveRecord,
}: Props) {
  const [search, setSearch] = useState('');
  const [executionFilter, setExecutionFilter] =
    useState<ExecutionFilter>('ALL');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('ALL');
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

  const isReview =
    count.status === 'REVIEW' || count.status === 'COMPLETED';

  useEffect(() => {
    setSearch('');
    setExecutionFilter('ALL');
    setReviewFilter('ALL');
  }, [selectedLocationCode, count.status]);

  const selectedLocation =
    count.locations.find(
      (location) => location.code === selectedLocationCode
    ) ??
    count.locations[0] ??
    null;

  const records = useMemo(() => {
    if (!selectedLocation) {
      return [];
    }
    return selectedLocation.records;
  }, [selectedLocation]);

  const query = search.trim().toLowerCase();
  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      if (query) {
        const haystack = `${record.name} ${record.sku}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      if (isReview) {
        const difference = isDifferenceRecord(record);
        if (reviewFilter === 'MATCH' && difference) {
          return false;
        }
        if (reviewFilter === 'DIFF' && !difference) {
          return false;
        }
        if (
          reviewFilter === 'RESOLVED' &&
          !(difference && isRecordResolved(record))
        ) {
          return false;
        }
        if (
          reviewFilter === 'PENDING' &&
          !(difference && !isRecordResolved(record))
        ) {
          return false;
        }
        if (reviewFilter === 'FINDING' && !record.isFinding) {
          return false;
        }
        return true;
      }
      if (executionFilter === 'PENDING' && record.counted !== null) {
        return false;
      }
      if (executionFilter === 'COUNTED' && record.counted === null) {
        return false;
      }
      return true;
    });
  }, [executionFilter, isReview, query, records, reviewFilter]);

  const reviewSummary = useMemo(() => {
    const counted = records.filter((record) => record.counted !== null);
    const missing = counted.reduce(
      (sum, record) =>
        sum + Math.max(0, record.expected - (record.counted ?? 0)),
      0
    );
    const surplus = counted.reduce(
      (sum, record) =>
        sum + Math.max(0, (record.counted ?? 0) - record.expected),
      0
    );
    const pending = counted.filter(
      (record) => record.counted !== record.expected
    ).length;
    return { missing, surplus, pending };
  }, [records]);

  const resolutionSummary = useMemo(
    () => summarizeResolutions(records),
    [records]
  );

  const selectedCounted = selectedLocation
    ? countedInLocation(selectedLocation)
    : 0;
  const selectedTotal = selectedLocation?.records.length ?? 0;
  const selectedDifferences = selectedLocation
    ? differencesInLocation(selectedLocation)
    : 0;

  const execFilters: Array<{ value: ExecutionFilter; label: string }> = [
    { value: 'ALL', label: 'Todos' },
    { value: 'PENDING', label: 'Pendientes' },
    { value: 'COUNTED', label: 'Contados' },
  ];
  const revFilters: Array<{ value: ReviewFilter; label: string }> =
    resolutionSummary.allResolved || count.status === 'COMPLETED'
      ? [
          { value: 'ALL', label: 'Todos' },
          { value: 'MATCH', label: 'Sin diferencias' },
          { value: 'RESOLVED', label: 'Resueltos' },
          { value: 'PENDING', label: 'Pendientes' },
          { value: 'FINDING', label: 'Hallazgos' },
        ]
      : [
          { value: 'ALL', label: 'Todos' },
          { value: 'MATCH', label: 'Sin diferencias' },
          { value: 'DIFF', label: 'Con diferencias' },
          { value: 'FINDING', label: 'Hallazgos' },
        ];

  useEffect(() => {
    if (resolutionSummary.allResolved || count.status === 'COMPLETED') {
      if (reviewFilter === 'DIFF') {
        setReviewFilter('ALL');
      }
    } else if (
      reviewFilter === 'RESOLVED' ||
      reviewFilter === 'PENDING'
    ) {
      setReviewFilter('ALL');
    }
  }, [count.status, resolutionSummary.allResolved, reviewFilter]);

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <section>
        <p className="mb-2 text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
          Ubicaciones ({count.locations.length})
        </p>
        <div className="space-y-2">
          {count.locations.map((location) => {
            const meta = locationMeta(location, count.status);
            const Icon = meta.icon;
            const selected = location.code === selectedLocation?.code;
            const counted = countedInLocation(location);
            const total = location.records.length;
            return (
              <button
                key={location.code}
                type="button"
                onClick={() => onSelectLocation(location.code)}
                className={cn(
                  'w-full rounded-md border bg-white px-3 py-2.5 text-left transition-colors dark:bg-slate-900',
                  selected
                    ? 'border-blue-500 ring-1 ring-blue-500'
                    : 'border-gray-200 hover:border-gray-300 dark:border-slate-700 dark:hover:border-slate-600'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold text-gray-900 dark:text-slate-100">
                    {location.code}
                  </p>
                  <p className="text-[9px] text-gray-500 dark:text-slate-400">
                    {counted}/{total}
                  </p>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                  <div
                    className={cn(
                      'h-1.5 rounded-full',
                      meta.tone === 'emerald'
                        ? 'bg-emerald-500'
                        : meta.tone === 'amber'
                          ? 'bg-amber-500'
                          : meta.tone === 'blue'
                            ? 'bg-blue-600'
                            : 'bg-gray-300 dark:bg-slate-600'
                    )}
                    style={{ width: `${meta.percentage}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-[9px] text-gray-500 dark:text-slate-400">
                    {location.zone}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-[9px] font-medium',
                      meta.tone === 'emerald'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : meta.tone === 'amber'
                          ? 'text-amber-700 dark:text-amber-300'
                          : meta.tone === 'blue'
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-gray-500 dark:text-slate-400'
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    {meta.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-gray-100 px-4 py-3 dark:border-slate-800">
          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            {selectedLocation?.code ?? '—'}
          </p>
          <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
            {selectedLocation?.zone ?? 'Sin ubicación'}
            {isReview
              ? ` · ${
                  selectedDifferences > 0
                    ? `${selectedDifferences} diferencia${
                        selectedDifferences === 1 ? '' : 's'
                      }`
                    : 'Sin diferencias'
                }`
              : ` · ${selectedCounted} de ${selectedTotal} registros contados`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2.5 dark:border-slate-800">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar producto o SKU..."
              className="h-8 pl-8 pr-8 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {isReview
              ? revFilters.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setReviewFilter(filter.value)}
                    className={cn(
                      'h-7 rounded-md border px-2 text-[10px] font-medium transition-colors',
                      reviewFilter === filter.value
                        ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300'
                        : 'border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/60'
                    )}
                  >
                    {filter.label}
                  </button>
                ))
              : execFilters.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setExecutionFilter(filter.value)}
                    className={cn(
                      'h-7 rounded-md border px-2 text-[10px] font-medium transition-colors',
                      executionFilter === filter.value
                        ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300'
                        : 'border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/60'
                    )}
                  >
                    {filter.label}
                  </button>
                ))}
          </div>

          {!isReview && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRegisterFinding}
              className="gap-1 text-[10px]"
            >
              <Plus className="h-3 w-3" />
              Registrar producto encontrado
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          {isReview ? (
            <table className="w-full min-w-[760px] text-xs">
              <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Producto</th>
                  <th className="px-3 py-2 text-right font-medium">
                    Esperado
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Físico</th>
                  <th className="px-3 py-2 text-right font-medium">
                    Diferencia
                  </th>
                  <th className="px-3 py-2 text-left font-medium">
                    {resolutionSummary.allResolved
                      ? 'Resolución'
                      : 'Estado de revisión'}
                  </th>
                  <th className="px-3 py-2 text-right font-medium">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-[10px] text-gray-500 dark:text-slate-400"
                    >
                      No hay registros para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record) => {
                    const counted = record.counted;
                    const difference =
                      counted === null ? null : counted - record.expected;
                    const hasDifference = isDifferenceRecord(record);
                    const resolution = record.resolution;
                    const resolved = isRecordResolved(record);
                    return (
                      <tr
                        key={record.id}
                        className="border-t border-gray-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2">
                          <ProductCell
                          record={record}
                          imageSrc={
                            record.imageUrl ??
                            imageBySku.get(record.sku.toUpperCase()) ??
                            null
                          }
                        />
                        </td>
                        <td className="px-3 py-2 text-right text-gray-700 dark:text-slate-300">
                          {numberFormatter.format(record.expected)}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-700 dark:text-slate-300">
                          {counted === null
                            ? '—'
                            : numberFormatter.format(counted)}
                        </td>
                        <td
                          className={cn(
                            'px-3 py-2 text-right font-medium',
                            difference === null || difference === 0
                              ? 'text-gray-500 dark:text-slate-400'
                              : difference < 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-300'
                          )}
                        >
                          {difference === null
                            ? '—'
                            : difference > 0
                              ? `+${difference}`
                              : difference}
                        </td>
                        <td className="px-3 py-2">
                          {!hasDifference ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Sin diferencias
                            </span>
                          ) : resolution?.type === 'ADJUSTMENT' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Ajuste{' '}
                              {resolution.adjustmentType === 'POSITIVE'
                                ? 'positivo'
                                : 'negativo'}
                              {resolution.status === 'EXECUTED'
                                ? ' ejecutado'
                                : ''}
                            </span>
                          ) : resolution?.type === 'RECONCILE' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Movimiento conciliado{' '}
                              {resolution.movementReference}
                            </span>
                          ) : resolution?.type === 'RELOCATION' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Reubicación registrada
                            </span>
                          ) : resolution?.type === 'RECOUNT' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              Reconteo pendiente
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              Pendiente de revisión
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {!hasDifference ? (
                            <button
                              type="button"
                              onClick={() =>
                                toast('Detalle del registro', {
                                  description: `${record.name} · SKU ${record.sku} · ${record.expected} esperado / ${record.counted} físico.`,
                                })
                              }
                              className="text-[10px] font-medium text-gray-500 hover:underline dark:text-slate-400"
                            >
                              Ver detalle
                            </button>
                          ) : resolution ? (
                            <button
                              type="button"
                              onClick={() =>
                                toast('Resolución registrada', {
                                  description:
                                    resolution.type === 'ADJUSTMENT'
                                      ? `Ajuste ${
                                          resolution.adjustmentType ===
                                          'POSITIVE'
                                            ? 'positivo'
                                            : 'negativo'
                                        } de ${resolution.quantity} unidades. ${resolution.justification}`
                                      : resolution.type === 'RECONCILE'
                                        ? `Conciliado con el movimiento ${resolution.movementReference}.`
                                        : resolution.type === 'RECOUNT'
                                          ? `Reconteo asignado a ${resolution.recountAssignee}.`
                                          : `Reubicación registrada desde ${resolution.destinationLocation}.`,
                                })
                              }
                              className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              Ver resolución
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onResolveRecord(record.id)}
                              className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              Revisar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[620px] text-xs">
              <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Producto</th>
                  <th className="px-3 py-2 text-center font-medium">
                    Cantidad física
                  </th>
                  <th className="px-3 py-2 text-left font-medium">Estado</th>
                  <th className="px-3 py-2 text-right font-medium">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-[10px] text-gray-500 dark:text-slate-400"
                    >
                      No hay registros para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record) => {
                    const counted = record.counted !== null;
                    return (
                      <tr
                        key={record.id}
                        className="border-t border-gray-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2">
                          <ProductCell
                          record={record}
                          imageSrc={
                            record.imageUrl ??
                            imageBySku.get(record.sku.toUpperCase()) ??
                            null
                          }
                        />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            value={record.counted ?? ''}
                            placeholder="—"
                            onChange={(event) => {
                              const raw = event.target.value;
                              onUpdateRecord(
                                selectedLocation?.code ?? '',
                                record.id,
                                raw === '' ? null : Number(raw)
                              );
                            }}
                            className="h-8 w-20 rounded-md border border-gray-200 bg-white px-2 text-center text-xs text-gray-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </td>
                        <td className="px-3 py-2">
                          {counted ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Contado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              Pendiente
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Acciones de ${record.name}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {counted && (
                                <DropdownMenuItem
                                  onClick={() =>
                                    onUpdateRecord(
                                      selectedLocation?.code ?? '',
                                      record.id,
                                      null
                                    )
                                  }
                                >
                                  <Clock className="mr-2 h-4 w-4" />
                                  Marcar como pendiente
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onClick={() =>
                                  toast('Detalle del registro', {
                                    description: `${record.name} · SKU ${record.sku}`,
                                  })
                                }
                              >
                                <Package className="mr-2 h-4 w-4" />
                                Ver detalle
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {isReview && count.status === 'COMPLETED' ? (
          <div className="space-y-1.5 border-t border-gray-200 bg-gray-50/60 px-4 py-2.5 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Resumen de resultados
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <span>
                Registros sin diferencias:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.withoutDifference}
                </strong>
              </span>
              <span>
                Diferencias resueltas:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.resolvedDifferences}
                </strong>
              </span>
              <span>
                Ajustes positivos:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.positiveAdjustments} registros (+
                  {resolutionSummary.positiveUnits} unidades)
                </strong>
              </span>
              <span>
                Ajustes negativos:{' '}
                <strong className="font-semibold text-red-600 dark:text-red-400">
                  {resolutionSummary.negativeAdjustments} registro
                  {resolutionSummary.negativeAdjustments === 1 ? '' : 's'} (-
                  {resolutionSummary.negativeUnits} unidades)
                </strong>
              </span>
              <span>
                Variación neta de los nuevos ajustes:{' '}
                <strong className="font-semibold">
                  {signedUnits(
                    resolutionSummary.positiveUnits -
                      resolutionSummary.negativeUnits
                  )}{' '}
                  unidades
                </strong>
              </span>
              <span>
                Movimientos conciliados:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.reconciledMovements}
                </strong>
              </span>
              <span>
                Reconciliaciones:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.relocations}
                </strong>
              </span>
              <span>
                Recontos pendientes:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.pendingRecounts}
                </strong>
              </span>
              <span>
                Ajustes pendientes:{' '}
                <strong className="font-semibold">0</strong>
              </span>
            </div>
          </div>
        ) : isReview && resolutionSummary.allResolved ? (
          <div className="space-y-1.5 border-t border-gray-200 bg-gray-50/60 px-4 py-2.5 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Resumen de resoluciones
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <span>
                Ajustes positivos:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.positiveAdjustments} registros (+
                  {resolutionSummary.positiveUnits} unidades)
                </strong>
              </span>
              <span>
                Ajustes negativos:{' '}
                <strong className="font-semibold text-red-600 dark:text-red-400">
                  {resolutionSummary.negativeAdjustments} registro
                  {resolutionSummary.negativeAdjustments === 1 ? '' : 's'} (-
                  {resolutionSummary.negativeUnits} unidades)
                </strong>
              </span>
              <span>
                Movimientos conciliados:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.reconciledMovements}
                </strong>
              </span>
              <span>
                Reconciliaciones:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.relocations}
                </strong>
              </span>
              <span>
                Recontos pendientes:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.pendingRecounts}
                </strong>
              </span>
              <span>
                Diferencias pendientes:{' '}
                <strong className="font-semibold">
                  {resolutionSummary.pendingDifferences}
                </strong>
              </span>
            </div>
          </div>
        ) : isReview ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 bg-gray-50/60 px-4 py-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
            <span>
              Unidades faltantes:{' '}
              <strong className="font-semibold">
                {reviewSummary.missing}
              </strong>
            </span>
            <span>
              Unidades sobrantes:{' '}
              <strong className="font-semibold">
                {reviewSummary.surplus}
              </strong>
            </span>
            <span>
              Diferencias pendientes de resolución:{' '}
              <strong className="font-semibold">
                {reviewSummary.pending}
              </strong>
            </span>
          </div>
        ) : null}
      </section>
    </div>
  );
}
