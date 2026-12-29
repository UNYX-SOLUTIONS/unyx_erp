'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  Clock,
  History,
  MapPin,
  Pencil,
  Power,
  QrCode,
  RefreshCw,
  StickyNote,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type {
  LocationActivityKind,
  LocationMovement,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';
import { getLocationTotals } from '../utils/location-inventory';
import {
  getLocationDimensions,
  type RackMeta,
} from '../utils/rack-meta';

interface Props {
  location: WarehouseLocationItem | null;
  rackMeta?: RackMeta | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (location: WarehouseLocationItem) => void;
  onToggleStatus: (location: WarehouseLocationItem) => void;
  onShowQr: (location: WarehouseLocationItem) => void;
  onOpenFullPage: (location: WarehouseLocationItem) => void;
}

type DetailTab = 'PRODUCTS' | 'MOVEMENTS' | 'ACTIVITY';

const LOCATION_TYPE_LABEL: Record<string, string> = {
  RACK: 'Rack',
  FLOOR: 'Almacenamiento en piso',
  DISPATCH: 'Despacho',
  UNAVAILABLE: 'No disponibles',
};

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

function StatCard({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: number;
  tone?: 'default' | 'success' | 'warning';
}) {
  return (
    <div
      className={cn(
        'rounded-lg border px-3.5 py-3',
        tone === 'success'
          ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10'
          : tone === 'warning'
            ? 'border-blue-200 bg-blue-50/60 dark:border-blue-500/30 dark:bg-blue-500/10'
            : 'border-gray-200 dark:border-slate-700'
      )}
    >
      <p
        className={cn(
          'text-xs leading-tight',
          tone === 'success'
            ? 'text-emerald-700 dark:text-emerald-300'
            : tone === 'warning'
              ? 'text-blue-700 dark:text-blue-300'
              : 'text-gray-500 dark:text-slate-400'
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-xl font-semibold',
          tone === 'success'
            ? 'text-emerald-700 dark:text-emerald-300'
            : tone === 'warning'
              ? 'text-blue-700 dark:text-blue-300'
              : 'text-gray-900 dark:text-slate-100'
        )}
      >
        {numberFormatter.format(value)}
      </p>
    </div>
  );
}

function InfoBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-gray-400 dark:text-slate-500">{label}</p>
      <div className="mt-0.5 text-sm font-medium text-gray-800 dark:text-slate-200">
        {children}
      </div>
    </div>
  );
}

export function LocationDetailSheet({
  location,
  rackMeta,
  open,
  onOpenChange,
  onEdit,
  onToggleStatus,
  onShowQr,
  onOpenFullPage,
}: Props) {
  const [tab, setTab] = useState<DetailTab>('PRODUCTS');

  useEffect(() => {
    setTab('PRODUCTS');
  }, [location?.id]);

  if (!location) {
    return null;
  }

  const active = location.status === 'ACTIVE';
  const totals = getLocationTotals(location);
  const dimensions = getLocationDimensions(location, rackMeta ?? null);
  const reversedActivity = [...location.activity].reverse();
  const tabs: Array<{ value: DetailTab; label: string; count: number }> = [
    {
      value: 'PRODUCTS',
      label: 'Productos',
      count: location.products.length,
    },
    {
      value: 'MOVEMENTS',
      label: 'Movimientos',
      count: location.movements.length,
    },
    {
      value: 'ACTIVITY',
      label: 'Historial',
      count: reversedActivity.length,
    },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2.5 pr-8">
            <SheetTitle className="font-mono text-xl">
              {location.code}
            </SheetTitle>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none',
                active
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  active ? 'bg-emerald-500' : 'bg-gray-400'
                )}
              />
              {active ? 'Activa' : 'Inactiva'}
            </span>
          </div>
          <SheetDescription className="text-sm">
            {location.warehouseCity} — {location.warehouseCode} ·{' '}
            {location.zone}
            {location.type === 'RACK' && location.rack
              ? ` · Rack ${location.rack}`
              : ` · ${LOCATION_TYPE_LABEL[location.type] ?? location.type}`}
            {location.level ? ` · Nivel ${location.level}` : ''}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Variantes"
              value={location.storedVariants}
            />
            <StatCard
              label="Unidades físicas"
              value={totals.physical}
            />
            <StatCard
              label="Reservadas"
              value={totals.reserved}
            />
            <StatCard
              label="Disponibles"
              value={totals.available}
              tone="success"
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-blue-100 bg-blue-50/40 p-4 dark:border-blue-500/30 dark:bg-blue-500/10 sm:grid-cols-4">
            <div>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Capacidad útil
              </p>
              <p className="mt-0.5 text-sm font-semibold text-blue-700 dark:text-blue-200">
                {numberFormatter.format(Number(dimensions.volume.toFixed(2)))}{' '}
                m³
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Dimensiones
              </p>
              <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                {dimensions.width} × {dimensions.depth} ×{' '}
                {dimensions.height} m
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Peso máximo
              </p>
              <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                {numberFormatter.format(dimensions.maxWeight)} kg
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Límite de ocupación
              </p>
              <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                {dimensions.occupancyLimit}%
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-gray-200 p-4 dark:border-slate-700 sm:grid-cols-2">
            <InfoBlock label="Nombre descriptivo">
              {location.name || 'Sin nombre descriptivo'}
            </InfoBlock>
            <InfoBlock label="Tipo de ubicación">
              {LOCATION_TYPE_LABEL[location.type] ?? location.type}
            </InfoBlock>
            {location.type === 'RACK' && (
              <InfoBlock label="Nivel del rack">
                {location.level || '—'}
              </InfoBlock>
            )}
            <InfoBlock label="Zona">
              {location.zone}
            </InfoBlock>
            <div className="sm:col-span-2">
              <InfoBlock label="Observaciones">
                <span className="font-normal text-gray-600 dark:text-slate-300">
                  {location.observations.trim() ||
                    'Sin observaciones registradas.'}
                </span>
              </InfoBlock>
            </div>
          </div>

          {!active && location.deactivation && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <p className="font-semibold">Ubicación inactiva</p>
              <p className="mt-1 text-xs">
                Desactivada por {location.deactivation.deactivatedBy} el{' '}
                {formatActivityDate(location.deactivation.deactivatedAt)}.
                Motivo: {location.deactivation.reason || 'Sin motivo indicado'}.
              </p>
            </div>
          )}

          <div className="mt-5 flex gap-1 border-b border-gray-200 dark:border-slate-700">
            {tabs.map((item) => {
              const isActive = tab === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setTab(item.value)}
                  className={cn(
                    '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200'
                  )}
                >
                  {item.label}
                  <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            {tab === 'PRODUCTS' &&
              (location.products.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-200 py-10 text-center dark:border-slate-700">
                  <p className="text-sm font-medium text-gray-600 dark:text-slate-300">
                    Sin productos almacenados
                  </p>
                  <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">
                    Esta ubicación no tiene existencias registradas.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {location.products.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-start gap-3 rounded-lg border border-gray-200 p-3.5 dark:border-slate-700"
                    >
                      <ProductThumbnail
                        src={product.imageUrl}
                        alt={product.name}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {product.name}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-slate-400">
                          SKU: {product.sku}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                          <span className="rounded-md border border-gray-200 px-2 py-0.5 text-gray-600 dark:border-slate-700 dark:text-slate-300">
                            {numberFormatter.format(product.physical)} físicas
                          </span>
                          {product.reserved > 0 && (
                            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                              {numberFormatter.format(product.reserved)}{' '}
                              reservadas
                            </span>
                          )}
                          {product.unavailable > 0 && (
                            <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                              {numberFormatter.format(product.unavailable)} no
                              disponibles
                            </span>
                          )}
                          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                            {numberFormatter.format(product.available)}{' '}
                            disponibles
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}

            {tab === 'MOVEMENTS' &&
              (location.movements.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-200 py-10 text-center dark:border-slate-700">
                  <Clock className="mx-auto mb-2 h-5 w-5 text-gray-300 dark:text-slate-600" />
                  <p className="text-sm font-medium text-gray-600 dark:text-slate-300">
                    Sin movimientos registrados
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {location.movements.map((movement) => {
                    const quantityColor =
                      movement.quantity < 0
                        ? 'text-red-600 dark:text-red-400'
                        : movement.showSign && movement.quantity > 0
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-gray-700 dark:text-slate-300';
                    return (
                      <div
                        key={movement.id}
                        className="rounded-lg border border-gray-200 p-3.5 dark:border-slate-700"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                              {movement.productName}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-slate-400">
                              SKU: {movement.sku} · {movement.code}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 text-sm font-semibold',
                              quantityColor
                            )}
                          >
                            {movementQuantityLabel(movement)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                          <span>{formatDate(movement.date)}</span>
                          <span className="rounded-full border border-gray-200 px-2 py-0.5 font-medium text-gray-600 dark:border-slate-700 dark:text-slate-300">
                            {movement.type}
                          </span>
                          <span>{movement.responsible}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}

            {tab === 'ACTIVITY' &&
              (reversedActivity.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-200 py-10 text-center dark:border-slate-700">
                  <History className="mx-auto mb-2 h-5 w-5 text-gray-300 dark:text-slate-600" />
                  <p className="text-sm font-medium text-gray-600 dark:text-slate-300">
                    Sin actividad registrada
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {reversedActivity.map((entry) => {
                    const Icon = ACTIVITY_ICON[entry.kind] ?? MapPin;
                    return (
                      <div key={entry.id} className="flex gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1 border-b border-gray-100 pb-3.5 pt-0.5 dark:border-slate-800">
                          <div className="flex flex-wrap items-start justify-between gap-1">
                            <p className="text-sm font-medium text-gray-800 dark:text-slate-200">
                              {entry.title}
                            </p>
                            <span className="whitespace-nowrap text-xs text-gray-400 dark:text-slate-500">
                              {formatActivityDate(entry.createdAt)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                            {entry.description}
                          </p>
                          <p className="mt-0.5 text-xs text-gray-400 dark:text-slate-500">
                            {entry.actor}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onOpenFullPage(location)}
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Ver ficha completa
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onShowQr(location)}
              className="h-9 gap-1.5 text-sm"
            >
              <QrCode className="h-4 w-4" />
              QR
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onToggleStatus(location)}
              className={cn(
                'h-9 gap-1.5 text-sm',
                active &&
                  'border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10'
              )}
            >
              {active ? (
                <Power className="h-4 w-4" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {active ? 'Desactivar' : 'Reactivar'}
            </Button>
            <Button
              size="sm"
              onClick={() => onEdit(location)}
              className="h-9 gap-1.5 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <Pencil className="h-4 w-4" />
              Editar
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
