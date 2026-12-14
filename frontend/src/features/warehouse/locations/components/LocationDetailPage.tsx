// frontend/src/features/warehouse/locations/components/LocationDetailPage.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  Info,
  MapPin,
  MoreVertical,
  Package,
  Pencil,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  StickyNote,
  X,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { WarehouseQrLabelDialog } from '@/features/warehouse/components/WarehouseQrLabelDialog';
import { useLocationStore } from '../stores/location-store';
import type {
  LocationActivityKind,
  LocationMovement,
} from '../types/warehouse-location.types';
import { getLocationTotals } from '../utils/location-inventory';
import { LocationDeactivateDialog } from './LocationDeactivateDialog';
import { LocationDeactivationBlockedDialog } from './LocationDeactivationBlockedDialog';
import { LocationFormSheet } from './LocationFormSheet';
import { LocationReactivateDialog } from './LocationReactivateDialog';

interface Props {
  locationId: string;
}

type DetailTab = 'EXISTENCIAS' | 'MOVIMIENTOS' | 'HISTORIAL';

const LOCATION_TYPE_LABEL: Record<string, string> = {
  RACK: 'Rack',
  FLOOR: 'Almacenamiento en piso',
  DISPATCH: 'Despacho',
  UNAVAILABLE: 'No disponibles',
};

const TABS: Array<{ value: DetailTab; label: string }> = [
  { value: 'EXISTENCIAS', label: 'Existencias' },
  { value: 'MOVIMIENTOS', label: 'Movimientos' },
  { value: 'HISTORIAL', label: 'Historial de actividad' },
];

const ACTIVITY_ICON: Record<LocationActivityKind, LucideIcon> = {
  created: MapPin,
  updated: Pencil,
  observations: StickyNote,
  deactivated: Power,
  reactivated: RefreshCw,
};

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

function formatActivityDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const datePart = new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
  const timePart = new Intl.DateTimeFormat('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${datePart}, ${timePart}`;
}

function movementQuantityLabel(movement: LocationMovement): string {
  if (movement.showSign && movement.quantity > 0) {
    return `+${movement.quantity}`;
  }
  return String(movement.quantity);
}

function StatBox({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-xl font-semibold',
          highlight
            ? 'text-blue-600 dark:text-blue-400'
            : 'text-gray-900 dark:text-slate-100'
        )}
      >
        {numberFormatter.format(value)}
      </p>
    </div>
  );
}

export function LocationDetailPage({ locationId }: Props) {
  const router = useRouter();
  const locations = useLocationStore((state) => state.locations);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);
  const deactivateLocation = useLocationStore(
    (state) => state.deactivateLocation
  );
  const reactivateLocation = useLocationStore(
    (state) => state.reactivateLocation
  );

  useEffect(() => {
    void fetchLocations();
  }, [fetchLocations]);
  const [tab, setTab] = useState<DetailTab>('EXISTENCIAS');
  const [editOpen, setEditOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [reactivateOpen, setReactivateOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [movementSearch, setMovementSearch] = useState('');
  const [movementType, setMovementType] = useState('all');
  const [movementPeriod, setMovementPeriod] = useState<'all' | '7' | '30'>(
    'all'
  );
  const [movementPage, setMovementPage] = useState(0);

  const location = useMemo(
    () =>
      locations.find(
        (candidate) =>
          candidate.id === locationId || candidate.code === locationId
      ) ?? null,
    [locationId, locations]
  );

  if (!location) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-5">
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <MapPin className="mb-3 h-8 w-8 text-gray-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
            No se encontró la ubicación solicitada.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push('/operations/warehouse/locations')}
            className="mt-4 gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a ubicaciones
          </Button>
        </div>
      </div>
    );
  }

  const totals = getLocationTotals(location);
  const totalPhysical = totals.physical;
  const totalReserved = totals.reserved;
  const totalAvailable = totals.available;

  const productQuery = productSearch.trim().toLowerCase();
  const filteredProducts = location.products.filter(
    (product) =>
      !productQuery ||
      `${product.name} ${product.sku}`.toLowerCase().includes(productQuery)
  );
  const filteredPhysical = filteredProducts.reduce(
    (sum, product) => sum + product.physical,
    0
  );
  const filteredReserved = filteredProducts.reduce(
    (sum, product) => sum + product.reserved,
    0
  );
  const filteredUnavailable = filteredProducts.reduce(
    (sum, product) => sum + product.unavailable,
    0
  );
  const filteredAvailable = filteredProducts.reduce(
    (sum, product) => sum + product.available,
    0
  );

  const movementTypes = Array.from(
    new Set(location.movements.map((movement) => movement.type))
  );
  const movementQuery = movementSearch.trim().toLowerCase();
  const filteredMovements = location.movements.filter((movement) => {
    if (movementType !== 'all' && movement.type !== movementType) {
      return false;
    }
    if (movementPeriod !== 'all') {
      const cutoff = new Date();
      cutoff.setHours(0, 0, 0, 0);
      cutoff.setDate(cutoff.getDate() - Number(movementPeriod));
      const movementDate = new Date(`${movement.date}T00:00:00`);
      if (movementDate.getTime() < cutoff.getTime()) {
        return false;
      }
    }
    if (movementQuery) {
      const haystack = [
        movement.code,
        movement.productName,
        movement.sku,
        movement.type,
        movement.responsible,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(movementQuery)) {
        return false;
      }
    }
    return true;
  });

  const movementPageSize = 6;
  const movementTotal = filteredMovements.length;
  const movementTotalPages = Math.max(
    1,
    Math.ceil(movementTotal / movementPageSize)
  );
  const safeMovementPage = Math.min(movementPage, movementTotalPages - 1);
  const movementRows = filteredMovements.slice(
    safeMovementPage * movementPageSize,
    safeMovementPage * movementPageSize + movementPageSize
  );
  const movementFrom =
    movementTotal === 0 ? 0 : safeMovementPage * movementPageSize + 1;
  const movementTo = Math.min(
    (safeMovementPage + 1) * movementPageSize,
    movementTotal
  );

  const reversedActivity = [...location.activity].reverse();
  const active = location.status === 'ACTIVE';

  const handleDeactivateClick = () => {
    if (totals.physical > 0 || totals.reserved > 0) {
      setBlockedOpen(true);
    } else {
      setDeactivateOpen(true);
    }
  };

  const handleDeactivateConfirm = async (reason: string) => {
    try {
      await deactivateLocation(location.id, reason);
      setDeactivateOpen(false);
      toast.success('Ubicación desactivada correctamente.', {
        description: `La ubicación ${location.code} ha sido desactivada.`,
      });
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo desactivar la ubicación.'));
    }
  };

  const handleReactivateConfirm = async (reason: string) => {
    try {
      await reactivateLocation(location.id, reason);
      setReactivateOpen(false);
      toast.success('Ubicación reactivada correctamente.', {
        description: `La ubicación ${location.code} está disponible nuevamente para operaciones de inventario.`,
      });
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo reactivar la ubicación.'));
    }
  };

  const exportStock = () => {
    const header = [
      'Producto',
      'SKU',
      'Unidades físicas',
      'Reservadas',
      'No disponibles',
      'Disponibles',
    ];
    const lines = [header.join(',')];
    for (const product of filteredProducts) {
      lines.push(
        [
          product.name,
          product.sku,
          product.physical,
          product.reserved,
          product.unavailable,
          product.available,
        ]
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `existencias-${location.code}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Existencias exportadas.');
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
        <Link href="/" className="hover:text-gray-600 dark:hover:text-slate-300">
          Inicio
        </Link>
        <span>›</span>
        <Link
          href="/operations/warehouse/inventory"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Bodega
        </Link>
        <span>›</span>
        <Link
          href="/operations/warehouse/locations"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Ubicaciones
        </Link>
        <span>›</span>
        <span className="font-medium text-gray-600 dark:text-slate-300">
          {location.code}
        </span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Ubicación {location.code}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            {location.warehouseCity} — {location.warehouseCode} ·{' '}
            {location.zone}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {active ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="gap-1.5"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar ubicación
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReactivateOpen(true)}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reactivar ubicación
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Acciones">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={exportStock}>
                <Download className="mr-2 h-4 w-4" />
                Exportar existencias
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setEditOpen(true)}>
                <Pencil className="mr-2 h-4 w-4" />
                Editar ubicación
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setQrOpen(true)}>
                <QrCode className="mr-2 h-4 w-4" />
                Generar código QR
              </DropdownMenuItem>
              {active ? (
                <DropdownMenuItem onClick={handleDeactivateClick}>
                  <Power className="mr-2 h-4 w-4" />
                  Desactivar ubicación
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={() => setReactivateOpen(true)}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Reactivar ubicación
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" />
                Imprimir ubicación
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid overflow-hidden rounded-lg border border-gray-200 bg-white text-xs dark:border-slate-700 dark:bg-slate-900 sm:grid-cols-3 xl:grid-cols-6">
        <div className="px-4 py-3">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Bodega
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {location.warehouseCity} — {location.warehouseCode}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Zona
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {location.zone}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Tipo de ubicación
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {LOCATION_TYPE_LABEL[location.type] ?? location.type}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Rack
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {location.rack || '—'}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Nivel
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {location.level || '—'}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Estado
          </p>
          <span className="mt-1 inline-flex items-center gap-1.5 font-medium text-gray-700 dark:text-slate-300">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                active ? 'bg-emerald-500' : 'bg-gray-400 dark:bg-slate-500'
              )}
            />
            {active ? 'Activa' : 'Inactiva'}
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatBox
          label="Variantes almacenadas"
          value={location.storedVariants}
        />
        <StatBox label="Unidades físicas" value={totalPhysical} />
        <StatBox label="Unidades reservadas" value={totalReserved} />
        <StatBox label="Unidades disponibles" value={totalAvailable} highlight />
      </div>

      {!active && (
        <div className="flex items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-500 dark:text-slate-400" />
          <div>
            <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">
              Ubicación inactiva.
            </p>
            <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
              Esta ubicación no está disponible para nuevas operaciones de
              inventario. Su información e historial se conservan.
            </p>
          </div>
        </div>
      )}

      <div>
        <div className="flex gap-1 border-b border-gray-200 dark:border-slate-700">
          {TABS.map((item) => {
            const isActive = tab === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2 text-xs font-medium transition-colors',
                  isActive
                    ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === 'EXISTENCIAS' &&
          (totalPhysical === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
              <span className="flex h-10 w-10 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                <Package className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-gray-800 dark:text-slate-200">
                Sin existencias.
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                No existen productos almacenados en esta ubicación.
              </p>
            </div>
          ) : (
          <div className="mt-4 overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-gray-100 px-4 py-3 dark:border-slate-800">
              <div className="relative w-full max-w-md">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <Input
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Buscar por nombre de producto o SKU..."
                  className="h-8 pl-8 pr-8 text-xs"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-xs">
                <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Producto</th>
                    <th className="px-4 py-2 text-right font-medium">
                      Unidades físicas
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      Reservadas
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      No disponibles
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      Disponibles
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-gray-500 dark:text-slate-400"
                      >
                        {location.products.length === 0
                          ? 'Esta ubicación no tiene existencias registradas.'
                          : 'No hay productos que coincidan con la búsqueda.'}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((product) => (
                      <tr
                        key={product.id}
                        className="border-t border-gray-100 dark:border-slate-800"
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                              <Package className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="font-medium text-gray-800 dark:text-slate-200">
                                {product.name}
                              </p>
                              <p className="text-[9px] text-gray-500 dark:text-slate-400">
                                {product.sku}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium text-gray-800 dark:text-slate-200">
                          {numberFormatter.format(product.physical)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-600 dark:text-slate-300">
                          {numberFormatter.format(product.reserved)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-600 dark:text-slate-300">
                          {numberFormatter.format(product.unavailable)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium text-gray-800 dark:text-slate-200">
                          {numberFormatter.format(product.available)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              toast('Detalle de producto', {
                                description: `${product.name} · SKU ${product.sku} · ${product.physical} físicas, ${product.reserved} reservadas, ${product.unavailable} no disponibles, ${product.available} disponibles.`,
                              })
                            }
                            className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                          >
                            Ver detalle
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {filteredProducts.length > 0 && (
                  <tfoot>
                    <tr className="border-t border-gray-200 bg-gray-50 font-semibold text-gray-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                      <td className="px-4 py-2.5">Total</td>
                      <td className="px-4 py-2.5 text-right">
                        {numberFormatter.format(filteredPhysical)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {numberFormatter.format(filteredReserved)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {numberFormatter.format(filteredUnavailable)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {numberFormatter.format(filteredAvailable)}
                      </td>
                      <td className="px-4 py-2.5" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
          ))}

        {tab === 'MOVIMIENTOS' && (
          <div className="mt-4 overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-slate-800">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <Input
                  value={movementSearch}
                  onChange={(event) => {
                    setMovementSearch(event.target.value);
                    setMovementPage(0);
                  }}
                  placeholder="Buscar por producto, SKU o código de movimiento..."
                  className="h-8 pl-8 pr-8 text-xs"
                />
                {movementSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setMovementSearch('');
                      setMovementPage(0);
                    }}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <select
                value={movementType}
                onChange={(event) => {
                  setMovementType(event.target.value);
                  setMovementPage(0);
                }}
                className="h-8 rounded-md border border-gray-200 bg-white px-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <option value="all">Tipo de movimiento</option>
                {movementTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <select
                value={movementPeriod}
                onChange={(event) => {
                  setMovementPeriod(event.target.value as 'all' | '7' | '30');
                  setMovementPage(0);
                }}
                className="h-8 rounded-md border border-gray-200 bg-white px-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <option value="all">Periodo</option>
                <option value="7">Últimos 7 días</option>
                <option value="30">Últimos 30 días</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-xs">
                <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">
                      Código de movimiento
                    </th>
                    <th className="px-4 py-2 text-left font-medium">Fecha</th>
                    <th className="px-4 py-2 text-left font-medium">
                      Producto y SKU
                    </th>
                    <th className="px-4 py-2 text-left font-medium">
                      Tipo de movimiento
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      Cantidad
                    </th>
                    <th className="px-4 py-2 text-left font-medium">
                      Responsable
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {movementRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-gray-500 dark:text-slate-400"
                      >
                        {location.movements.length === 0
                          ? 'Aún no hay movimientos registrados para esta ubicación.'
                          : 'No se encontraron movimientos con los filtros seleccionados.'}
                      </td>
                    </tr>
                  ) : (
                    movementRows.map((movement) => {
                      const quantityColor =
                        movement.quantity < 0
                          ? 'text-red-600 dark:text-red-400'
                          : movement.showSign && movement.quantity > 0
                            ? 'text-emerald-600 dark:text-emerald-300'
                            : 'text-gray-700 dark:text-slate-300';
                      return (
                        <tr
                          key={movement.id}
                          className="border-t border-gray-100 dark:border-slate-800"
                        >
                          <td className="px-4 py-2.5 font-medium text-gray-800 dark:text-slate-200">
                            {movement.code}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600 dark:text-slate-300">
                            {formatDate(movement.date)}
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-gray-800 dark:text-slate-200">
                              {movement.productName}
                            </p>
                            <p className="text-[9px] text-gray-500 dark:text-slate-400">
                              {movement.sku}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 text-gray-600 dark:text-slate-300">
                            {movement.type}
                          </td>
                          <td
                            className={cn(
                              'px-4 py-2.5 text-right font-medium',
                              quantityColor
                            )}
                          >
                            {movementQuantityLabel(movement)}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600 dark:text-slate-300">
                            {movement.responsible}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                toast('Detalle del movimiento', {
                                  description: `${movement.code} · ${movement.type} · ${movement.productName} (${movement.sku}) · ${movementQuantityLabel(movement)} unidades · ${movement.responsible}.`,
                                })
                              }
                              className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              Ver movimiento
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-4 py-2.5 text-[10px] text-gray-500 dark:border-slate-700 dark:text-slate-400">
              <span>
                Mostrando {movementFrom}-{movementTo} de {movementTotal}{' '}
                movimientos
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setMovementPage((page) => Math.max(0, page - 1))
                  }
                  disabled={safeMovementPage <= 0}
                  className="h-7 text-[10px]"
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setMovementPage((page) =>
                      Math.min(movementTotalPages - 1, page + 1)
                    )
                  }
                  disabled={safeMovementPage >= movementTotalPages - 1}
                  className="h-7 text-[10px]"
                >
                  Siguiente
                </Button>
              </div>
            </div>
          </div>
        )}

        {tab === 'HISTORIAL' && (
          <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
              Historial de actividad
            </h2>
            {reversedActivity.length === 0 ? (
              <p className="mt-3 text-xs text-gray-500 dark:text-slate-400">
                Aún no hay actividad registrada para esta ubicación.
              </p>
            ) : (
              <div className="relative mt-4 space-y-4 border-l border-gray-200 pl-6 dark:border-slate-700">
                {reversedActivity.map((entry) => {
                  const Icon = ACTIVITY_ICON[entry.kind] ?? MapPin;
                  return (
                    <div key={entry.id} className="relative">
                      <span className="absolute -left-[37px] top-0 flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                        <Icon className="h-3 w-3" />
                      </span>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold text-gray-800 dark:text-slate-200">
                            {entry.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-gray-600 dark:text-slate-300">
                            {entry.description}
                          </p>
                        </div>
                        <span className="whitespace-nowrap text-[10px] text-gray-400 dark:text-slate-500">
                          {formatActivityDate(entry.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {!active && location.deactivation && (
        <section className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Información de desactivación
          </h2>
          <div className="mt-3 grid gap-4 text-[10px] sm:grid-cols-3">
            <div>
              <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Desactivado por
              </p>
              <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
                {location.deactivation.deactivatedBy}
              </p>
            </div>
            <div>
              <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Fecha de desactivación
              </p>
              <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
                {formatActivityDate(location.deactivation.deactivatedAt)}
              </p>
            </div>
            <div>
              <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Motivo de desactivación
              </p>
              <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
                {location.deactivation.reason}
              </p>
            </div>
          </div>
        </section>
      )}

      <section className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
          Observaciones
        </h2>
        <p className="mt-2 text-xs text-gray-600 dark:text-slate-300">
          {location.observations.trim() || 'Sin observaciones registradas.'}
        </p>
      </section>

      <LocationFormSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        mode="edit"
        location={location}
      />

      <LocationDeactivateDialog
        location={location}
        open={deactivateOpen}
        onOpenChange={setDeactivateOpen}
        onConfirm={handleDeactivateConfirm}
      />

      <LocationDeactivationBlockedDialog
        location={location}
        open={blockedOpen}
        onOpenChange={setBlockedOpen}
        onViewStock={() => {
          setBlockedOpen(false);
          setTab('EXISTENCIAS');
        }}
      />

      <LocationReactivateDialog
        location={location}
        open={reactivateOpen}
        onOpenChange={setReactivateOpen}
        onConfirm={handleReactivateConfirm}
      />

      <WarehouseQrLabelDialog
        open={qrOpen}
        onOpenChange={setQrOpen}
        labelCode={`${location.warehouseCode}-${location.code}`}
        subtitle={`${location.warehouseCity} — ${location.warehouseCode} · ${location.zone}`}
      />
    </div>
  );
}
