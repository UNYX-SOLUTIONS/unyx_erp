// frontend/src/features/warehouse/counts/components/NewCountSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Check,
  ClipboardList,
  Clock,
  Info,
  ListChecks,
  MapPin,
  Package,
  Plus,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { useInventoryProducts } from '@/features/warehouse/inventory/hooks/useInventoryData';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useCountStore } from '../stores/count-store';
import type {
  CountLocationScope,
  CountType,
  CountVariantScope,
} from '../types/inventory-count.types';
import {
  COUNT_RESPONSIBLES,
  COUNT_SCOPE_ESTIMATES,
  COUNT_TYPE_LABEL,
  COUNT_WAREHOUSES,
  getCountLocations,
  getCountVariants,
  getCountWarehouse,
  getCountZones,
} from '../utils/count-catalog';

type Step = 1 | 2 | 3;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STEP_LABELS = ['Información', 'Alcance', 'Confirmación'];

const TYPE_OPTIONS: Array<{
  value: CountType;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    value: 'GENERAL',
    label: 'General',
    description: 'Verificación de todo el inventario físico de la bodega.',
    icon: ClipboardList,
  },
  {
    value: 'LOCATION',
    label: 'Por ubicación',
    description:
      'Verificación de los productos almacenados en una o varias ubicaciones específicas.',
    icon: MapPin,
  },
  {
    value: 'SELECTIVE',
    label: 'Selectivo',
    description:
      'Verificación de productos o variantes específicas de la bodega.',
    icon: ListChecks,
  },
];

const numberFormatter = new Intl.NumberFormat('es-EC');

function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function formatDateLabel(value: string): string {
  if (!value) {
    return 'Sin fecha';
  }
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

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

function FieldLabel({
  children,
  required,
}: {
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
      {children}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </p>
  );
}

function InfoNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function SummaryCard({
  warehouseLabel,
  responsible,
  scheduledDate,
  type,
}: {
  warehouseLabel: string;
  responsible: string;
  scheduledDate: string;
  type: CountType;
}) {
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px]">
        {[
          { label: 'Bodega', value: warehouseLabel },
          { label: 'Responsable', value: responsible },
          {
            label: 'Fecha programada',
            value: formatDateLabel(scheduledDate),
          },
          { label: 'Tipo de conteo', value: COUNT_TYPE_LABEL[type] },
        ].map((row) => (
          <div key={row.label}>
            <p className="text-[9px] text-gray-400 dark:text-slate-500">
              {row.label}
            </p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {row.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50/50 px-3 py-3 dark:border-slate-800 dark:bg-slate-800/40">
      <p className="text-[8px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
        {numberFormatter.format(value)}
      </p>
    </div>
  );
}

export function NewCountSheet({ open, onOpenChange }: Props) {
  const createCount = useCountStore((state) => state.createCount);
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
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [warehouseCode, setWarehouseCode] = useState('GYE');
  const [type, setType] = useState<CountType>('LOCATION');
  const [responsible, setResponsible] = useState('Carlos Vera');
  const [scheduledDate, setScheduledDate] = useState(todayIso());
  const [observations, setObservations] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [selectedLocationCodes, setSelectedLocationCodes] = useState<
    string[]
  >([]);
  const [variantQuery, setVariantQuery] = useState('');
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setStep(1);
      setWarehouseCode('GYE');
      setType('LOCATION');
      setResponsible('Carlos Vera');
      setScheduledDate(todayIso());
      setObservations('');
      setLocationQuery('');
      setZoneFilter('all');
      setSelectedLocationCodes([]);
      setVariantQuery('');
      setSelectedVariantIds([]);
    }
    wasOpenRef.current = open;
  }, [open]);

  const warehouse = getCountWarehouse(warehouseCode);
  const locations = getCountLocations(warehouseCode);
  const zones = getCountZones(warehouseCode);
  const variants = getCountVariants(warehouseCode);
  const estimates =
    COUNT_SCOPE_ESTIMATES[warehouseCode] ?? COUNT_SCOPE_ESTIMATES.GYE;

  const filteredLocations = useMemo(() => {
    const query = locationQuery.trim().toLowerCase();
    return locations.filter((location) => {
      if (zoneFilter !== 'all' && location.zone !== zoneFilter) {
        return false;
      }
      if (query && !location.code.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [locationQuery, locations, zoneFilter]);

  const allFilteredSelected =
    filteredLocations.length > 0 &&
    filteredLocations.every((location) =>
      selectedLocationCodes.includes(location.code)
    );

  const selectedLocations = locations.filter((location) =>
    selectedLocationCodes.includes(location.code)
  );
  const selectedLocationRecords = selectedLocations.reduce(
    (sum, location) => sum + location.variants,
    0
  );

  const selectedVariantScopes = variants.filter((variant) =>
    selectedVariantIds.includes(variant.variantId)
  );
  const selectedVariantRecords = selectedVariantScopes.reduce(
    (sum, variant) => sum + variant.locations,
    0
  );

  const variantResults = useMemo(() => {
    const query = variantQuery.trim().toLowerCase();
    if (query.length < 2) {
      return [];
    }
    return variants.filter((variant) =>
      `${variant.name} ${variant.sku}`.toLowerCase().includes(query)
    );
  }, [variantQuery, variants]);

  const canStepTwo =
    type === 'GENERAL' ||
    (type === 'LOCATION'
      ? selectedLocationCodes.length > 0
      : selectedVariantIds.length > 0);
  const canStepOne = Boolean(responsible && scheduledDate);

  const changeWarehouse = (code: string) => {
    const nextWarehouse = getCountWarehouse(code);
    setWarehouseCode(code);
    setResponsible(nextWarehouse.responsible);
    setSelectedLocationCodes([]);
    setSelectedVariantIds([]);
    setLocationQuery('');
    setVariantQuery('');
    setZoneFilter('all');
  };

  const toggleLocation = (code: string) => {
    setSelectedLocationCodes((current) =>
      current.includes(code)
        ? current.filter((candidate) => candidate !== code)
        : [...current, code]
    );
  };

  const toggleAllFiltered = () => {
    const filteredCodes = filteredLocations.map((location) => location.code);
    setSelectedLocationCodes((current) => {
      if (allFilteredSelected) {
        return current.filter((code) => !filteredCodes.includes(code));
      }
      return Array.from(new Set([...current, ...filteredCodes]));
    });
  };

  const addVariant = (variantId: string) => {
    setSelectedVariantIds((current) =>
      current.includes(variantId) ? current : [...current, variantId]
    );
    setVariantQuery('');
  };

  const removeVariant = (variantId: string) => {
    setSelectedVariantIds((current) =>
      current.filter((candidate) => candidate !== variantId)
    );
  };

  const buildLocationScopes = (): CountLocationScope[] =>
    selectedLocations.map((location) => ({
      code: location.code,
      zone: location.zone,
      variants: location.variants,
      estimatedRecords: location.variants,
      countedRecords: 0,
      records: [],
    }));

  const buildVariantScopes = (): CountVariantScope[] =>
    selectedVariantScopes.map((variant) => ({
      variantId: variant.variantId,
      name: variant.name,
      sku: variant.sku,
      locations: variant.locations,
      estimatedRecords: variant.locations,
      countedRecords: 0,
    }));

  const scopeSummary = (() => {
    if (type === 'LOCATION') {
      return {
        locations: selectedLocations.length,
        variants: selectedLocationRecords,
        records: selectedLocationRecords,
      };
    }
    if (type === 'SELECTIVE') {
      return {
        locations: selectedVariantRecords,
        variants: selectedVariantScopes.length,
        records: selectedVariantRecords,
      };
    }
    return {
      locations: estimates.locations,
      variants: estimates.variants,
      records: estimates.records,
    };
  })();

  const handleCreate = async () => {
    if (submitting) return;
    const locationScopes =
      type === 'LOCATION' ? buildLocationScopes() : [];
    const variantScopes =
      type === 'SELECTIVE' ? buildVariantScopes() : [];
    if (type === 'LOCATION' && locationScopes.length === 0) {
      toast.error('Selecciona al menos una ubicación para el conteo.');
      return;
    }
    if (type === 'SELECTIVE' && variantScopes.length === 0) {
      toast.error('Selecciona al menos una variante para el conteo.');
      return;
    }

    const selectedZones =
      type === 'LOCATION'
        ? Array.from(new Set(locationScopes.map((location) => location.zone)))
        : zones.map((zone) => zone.name);

    setSubmitting(true);
    try {
      const created = await createCount({
        warehouse,
        type,
        responsible,
        scheduledDate,
        observations: observations.trim(),
        estimatedLocations: scopeSummary.locations,
        estimatedVariants: scopeSummary.variants,
        estimatedRecords: scopeSummary.records,
        zones: selectedZones,
        locations: locationScopes,
        variants: variantScopes,
      });

      toast.success('Conteo creado correctamente', {
        description: `El conteo ${created.code} ha sido registrado y asignado a ${responsible}.`,
      });
      onOpenChange(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo crear el conteo.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-xl">
        <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
          <SheetTitle>Nuevo conteo</SheetTitle>
          <SheetDescription>
            Programa una verificación física del inventario de tu bodega.
          </SheetDescription>
        </SheetHeader>

        <div className="flex items-center gap-2 border-b border-gray-100 px-6 py-3 dark:border-slate-800">
          {STEP_LABELS.map((label, index) => {
            const number = (index + 1) as Step;
            const active = step === number;
            const done = step > number;
            return (
              <div key={label} className="flex flex-1 items-center gap-2">
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold',
                    done && 'border-emerald-500 bg-emerald-500 text-white',
                    active && 'border-blue-600 bg-blue-600 text-white',
                    !done &&
                      !active &&
                      'border-gray-300 bg-white text-gray-400 dark:border-slate-600 dark:bg-slate-900'
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : number}
                </span>
                <span
                  className={cn(
                    'text-[10px] font-medium',
                    active
                      ? 'text-blue-700 dark:text-blue-300'
                      : done
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-gray-400 dark:text-slate-500'
                  )}
                >
                  {label}
                </span>
                {index < STEP_LABELS.length - 1 && (
                  <span
                    className={cn(
                      'h-px flex-1',
                      done
                        ? 'bg-emerald-400 dark:bg-emerald-500'
                        : 'bg-gray-200 dark:bg-slate-700'
                    )}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {step === 1 && (
            <>
              <SectionLabel>Información del conteo</SectionLabel>

              <div>
                <FieldLabel required>Bodega</FieldLabel>
                <select
                  value={warehouseCode}
                  onChange={(event) => changeWarehouse(event.target.value)}
                  className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {COUNT_WAREHOUSES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.city} — {item.code}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel required>Tipo de conteo</FieldLabel>
                <div className="space-y-2">
                  {TYPE_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const selected = type === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setType(option.value)}
                        className={cn(
                          'flex w-full items-start gap-3 rounded-md border px-3 py-2.5 text-left transition-colors',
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
                          <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                            {option.label}
                          </p>
                          <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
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

              <div>
                <FieldLabel required>Responsable del conteo</FieldLabel>
                <select
                  value={responsible}
                  onChange={(event) => setResponsible(event.target.value)}
                  className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {COUNT_RESPONSIBLES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel required>Fecha programada</FieldLabel>
                <Input
                  type="date"
                  value={scheduledDate}
                  onChange={(event) => setScheduledDate(event.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <FieldLabel>Observaciones (opcional)</FieldLabel>
                <Textarea
                  value={observations}
                  onChange={(event) => setObservations(event.target.value)}
                  placeholder="Agregar instrucciones o comentarios sobre el conteo..."
                  rows={3}
                  maxLength={1000}
                  className="text-xs"
                />
              </div>

              <InfoNote>
                El conteo se creará en estado <strong>Pendiente</strong>. No se
                realizarán ajustes de inventario hasta que las cantidades
                físicas sean verificadas y las diferencias sean revisadas y
                aprobadas.
              </InfoNote>
            </>
          )}

          {step === 2 && (
            <>
              <SummaryCard
                warehouseLabel={`${warehouse.city} — ${warehouse.code}`}
                responsible={responsible}
                scheduledDate={scheduledDate}
                type={type}
              />

              {type === 'GENERAL' && (
                <>
                  <InfoNote>
                    Se verificarán todas las existencias físicas de la bodega
                    seleccionada, incluyendo unidades disponibles, reservadas y
                    no disponibles.
                  </InfoNote>

                  <div className="space-y-2">
                    <SectionLabel>Resumen estimado del alcance</SectionLabel>
                    <div className="grid grid-cols-3 gap-2">
                      <StatBox
                        label="Ubicaciones"
                        value={estimates.locations}
                      />
                      <StatBox
                        label="Variantes de productos"
                        value={estimates.variants}
                      />
                      <StatBox
                        label="Registros de conteo"
                        value={estimates.records}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <SectionLabel>Zonas incluidas</SectionLabel>
                    <div className="rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700">
                      <ul className="space-y-2">
                        {zones.map((zone) => (
                          <li
                            key={zone.name}
                            className="flex items-center gap-2 text-[10px] text-gray-700 dark:text-slate-300"
                          >
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                            <span>
                              {zone.name}
                              {zone.description ? ` — ${zone.description}` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <InfoNote>
                    No es necesario seleccionar productos individualmente para
                    un conteo general.
                  </InfoNote>
                </>
              )}

              {type === 'LOCATION' && (
                <>
                  <SectionLabel>Seleccionar ubicaciones</SectionLabel>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px] flex-1">
                      <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                      <Input
                        value={locationQuery}
                        onChange={(event) =>
                          setLocationQuery(event.target.value)
                        }
                        placeholder="Buscar por código o nombre de ubicación"
                        className="h-9 pl-8 pr-8 text-xs"
                      />
                      {locationQuery && (
                        <button
                          type="button"
                          onClick={() => setLocationQuery('')}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <select
                      value={zoneFilter}
                      onChange={(event) => setZoneFilter(event.target.value)}
                      className="h-9 w-40 rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="all">Todas las zonas</option>
                      {zones.map((zone) => (
                        <option key={zone.name} value={zone.name}>
                          {zone.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-[10px] text-gray-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleAllFiltered}
                      className="h-3.5 w-3.5 rounded border-gray-300 accent-blue-600"
                    />
                    Seleccionar todas las ubicaciones filtradas
                  </label>

                  <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                    <table className="w-full text-[10px]">
                      <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="w-8 px-2 py-2" />
                          <th className="px-2 py-2 text-left font-medium">
                            Ubicación
                          </th>
                          <th className="px-2 py-2 text-left font-medium">
                            Zona
                          </th>
                          <th className="px-2 py-2 text-right font-medium">
                            Variantes
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLocations.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-3 py-6 text-center text-gray-500 dark:text-slate-400"
                            >
                              No se encontraron ubicaciones.
                            </td>
                          </tr>
                        ) : (
                          filteredLocations.map((location) => {
                            const selected = selectedLocationCodes.includes(
                              location.code
                            );
                            return (
                              <tr
                                key={location.code}
                                onClick={() => toggleLocation(location.code)}
                                className={cn(
                                  'cursor-pointer border-t border-gray-100 dark:border-slate-800',
                                  selected &&
                                    'bg-blue-50/40 dark:bg-blue-500/10'
                                )}
                              >
                                <td className="px-2 py-2">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() =>
                                      toggleLocation(location.code)
                                    }
                                    onClick={(event) =>
                                      event.stopPropagation()
                                    }
                                    className="h-3.5 w-3.5 rounded border-gray-300 accent-blue-600"
                                  />
                                </td>
                                <td className="px-2 py-2 font-medium text-gray-800 dark:text-slate-200">
                                  {location.code}
                                </td>
                                <td className="px-2 py-2 text-gray-600 dark:text-slate-300">
                                  {location.zone}
                                </td>
                                <td className="px-2 py-2 text-right text-gray-600 dark:text-slate-300">
                                  {location.variants}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                    <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                      <span>
                        Ubicaciones seleccionadas:{' '}
                        {selectedLocationCodes.length}
                      </span>
                      <span>
                        Registros de conteo estimados:{' '}
                        {numberFormatter.format(selectedLocationRecords)}
                      </span>
                    </div>
                  </div>

                  <InfoNote>
                    Se verificarán todos los productos almacenados en las
                    ubicaciones seleccionadas, independientemente de su
                    disponibilidad comercial.
                  </InfoNote>
                </>
              )}

              {type === 'SELECTIVE' && (
                <>
                  <SectionLabel>Seleccionar productos</SectionLabel>

                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                    <Input
                      value={variantQuery}
                      onChange={(event) =>
                        setVariantQuery(event.target.value)
                      }
                      placeholder="Buscar producto por nombre o SKU..."
                      className="h-9 pl-8 pr-8 text-xs"
                    />
                    {variantQuery && (
                      <button
                        type="button"
                        onClick={() => setVariantQuery('')}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {variantQuery.trim().length >= 2 && (
                    <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                      {variantResults.length === 0 ? (
                        <p className="px-3 py-5 text-center text-[10px] text-gray-500 dark:text-slate-400">
                          No se encontraron productos.
                        </p>
                      ) : (
                        variantResults.map((variant) => {
                          const selected = selectedVariantIds.includes(
                            variant.variantId
                          );
                          return (
                            <button
                              key={variant.variantId}
                              type="button"
                              onClick={() => addVariant(variant.variantId)}
                              className="flex w-full items-center gap-2 border-b border-gray-100 px-3 py-2 text-left last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                            >
                              <ProductThumbnail
                                src={imageBySku.get(variant.sku.toUpperCase()) ?? null}
                                alt={variant.name}
                                size="xs"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-semibold text-gray-800 dark:text-slate-200">
                                  {variant.name}
                                </p>
                                <p className="text-[9px] text-gray-500 dark:text-slate-400">
                                  SKU: {variant.sku} ·{' '}
                                  {variant.locations} ubicaciones
                                </p>
                              </div>
                              {selected ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Plus className="h-3.5 w-3.5 text-blue-600" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}

                  <SectionLabel>
                    Productos agregados ({selectedVariantIds.length})
                  </SectionLabel>

                  {selectedVariantScopes.length === 0 ? (
                    <div className="rounded-md border border-dashed border-gray-200 px-4 py-8 text-center dark:border-slate-700">
                      <Package className="mx-auto mb-2 h-5 w-5 text-gray-300 dark:text-slate-600" />
                      <p className="text-[10px] text-gray-500 dark:text-slate-400">
                        Aún no ha agregado productos al conteo
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedVariantScopes.map((variant) => (
                        <div
                          key={variant.variantId}
                          className="flex items-start gap-2.5 rounded-md border border-gray-200 p-3 dark:border-slate-700"
                        >
                          <ProductThumbnail
                            src={imageBySku.get(variant.sku.toUpperCase()) ?? null}
                            alt={variant.name}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-gray-900 dark:text-slate-100">
                              {variant.name}
                            </p>
                            <p className="text-[10px] text-gray-500 dark:text-slate-400">
                              SKU: {variant.sku}
                            </p>
                            <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                              Ubicaciones registradas: {variant.locations}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              removeVariant(variant.variantId)
                            }
                            aria-label={`Quitar ${variant.name}`}
                            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-md border border-gray-200 px-3 py-2.5 text-[10px] dark:border-slate-700">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-slate-400">
                        Variantes seleccionadas:
                      </span>
                      <span className="font-semibold text-gray-800 dark:text-slate-200">
                        {selectedVariantScopes.length}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-gray-500 dark:text-slate-400">
                        Registros de conteo estimados:
                      </span>
                      <span className="font-semibold text-gray-800 dark:text-slate-200">
                        {numberFormatter.format(selectedVariantRecords)}
                      </span>
                    </div>
                  </div>

                  <InfoNote>
                    Se verificarán las variantes seleccionadas en todas sus
                    ubicaciones dentro de la bodega {warehouse.city} —{' '}
                    {warehouse.code}.
                  </InfoNote>
                </>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <SectionLabel>Información del conteo</SectionLabel>
              <div className="rounded-md border border-gray-200 p-3 dark:border-slate-700">
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px]">
                  {[
                    {
                      label: 'Bodega',
                      value: `${warehouse.city} — ${warehouse.code}`,
                    },
                    {
                      label: 'Tipo de conteo',
                      value: COUNT_TYPE_LABEL[type],
                    },
                    { label: 'Responsable', value: responsible },
                    {
                      label: 'Fecha programada',
                      value: formatDateLabel(scheduledDate),
                    },
                  ].map((row) => (
                    <div key={row.label}>
                      <p className="text-gray-400 dark:text-slate-500">
                        {row.label}
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {row.value}
                      </p>
                    </div>
                  ))}
                  <div className="col-span-2 border-t border-gray-100 pt-2 dark:border-slate-800">
                    <p className="text-gray-400 dark:text-slate-500">
                      Observaciones
                    </p>
                    <p className="mt-0.5 text-gray-700 dark:text-slate-300">
                      {observations.trim() || 'Sin observaciones'}
                    </p>
                  </div>
                </div>
              </div>

              <SectionLabel>Alcance del conteo</SectionLabel>

              {type === 'LOCATION' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-gray-600 dark:text-slate-300">
                    <span>
                      Ubicaciones seleccionadas: {selectedLocations.length}
                    </span>
                    <span>
                      Registros de conteo estimados:{' '}
                      {numberFormatter.format(selectedLocationRecords)}
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                    <table className="w-full text-[10px]">
                      <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">
                            Ubicación
                          </th>
                          <th className="px-3 py-2 text-left font-medium">
                            Zona
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Variantes
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedLocations.map((location) => (
                          <tr
                            key={location.code}
                            className="border-t border-gray-100 dark:border-slate-800"
                          >
                            <td className="px-3 py-2 text-gray-700 dark:text-slate-300">
                              {location.code}
                            </td>
                            <td className="px-3 py-2 text-gray-600 dark:text-slate-400">
                              {location.zone}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-700 dark:text-slate-300">
                              {location.variants}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="flex justify-end border-t border-gray-200 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                      Total de registros estimados:{' '}
                      <strong className="ml-1 font-semibold">
                        {numberFormatter.format(selectedLocationRecords)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {type === 'SELECTIVE' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-gray-600 dark:text-slate-300">
                    <span>
                      Variantes seleccionadas: {selectedVariantScopes.length}
                    </span>
                    <span>
                      Registros de conteo estimados:{' '}
                      {numberFormatter.format(selectedVariantRecords)}
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                    <table className="w-full text-[10px]">
                      <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">
                            Variante
                          </th>
                          <th className="px-3 py-2 text-left font-medium">
                            SKU
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Ubicaciones registradas
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedVariantScopes.map((variant) => (
                          <tr
                            key={variant.variantId}
                            className="border-t border-gray-100 dark:border-slate-800"
                          >
                            <td className="px-3 py-2 text-gray-700 dark:text-slate-300">
                              {variant.name}
                            </td>
                            <td className="px-3 py-2 text-gray-500 dark:text-slate-400">
                              {variant.sku}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-700 dark:text-slate-300">
                              {variant.locations}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="flex justify-end border-t border-gray-200 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                      Total de registros estimados:{' '}
                      <strong className="ml-1 font-semibold">
                        {numberFormatter.format(selectedVariantRecords)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {type === 'GENERAL' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <StatBox label="Ubicaciones" value={estimates.locations} />
                    <StatBox
                      label="Variantes de productos"
                      value={estimates.variants}
                    />
                    <StatBox
                      label="Registros de conteo"
                      value={estimates.records}
                    />
                  </div>
                  <div className="rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700">
                    <ul className="space-y-2">
                      {zones.map((zone) => (
                        <li
                          key={zone.name}
                          className="flex items-center gap-2 text-[10px] text-gray-700 dark:text-slate-300"
                        >
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span>
                            {zone.name}
                            {zone.description ? ` — ${zone.description}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <SectionLabel>Resumen de la operación</SectionLabel>
              <div className="space-y-1 rounded-md border border-gray-200 px-3 py-2.5 text-[10px] dark:border-slate-700">
                {[
                  {
                    label: 'Estado inicial',
                    value: (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-300">
                        <Clock className="h-3 w-3" />
                        Pendiente
                      </span>
                    ),
                  },
                  {
                    label: 'Conteo físico',
                    value: 'Pendiente de inicio',
                  },
                  {
                    label: 'Revisión de diferencias',
                    value: 'Pendiente',
                  },
                  {
                    label: 'Ajustes de inventario',
                    value: 'No generados',
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-4"
                  >
                    <span className="text-gray-500 dark:text-slate-400">
                      {row.label}
                    </span>
                    <span className="text-right text-gray-700 dark:text-slate-300">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              <InfoNote>
                Al crear el conteo, se registrará una tarea pendiente para el
                responsable asignado. Las existencias de inventario no serán
                modificadas hasta que el conteo físico sea completado y las
                diferencias sean revisadas y aprobadas.
              </InfoNote>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (step === 1) {
                onOpenChange(false);
              } else {
                setStep((step - 1) as Step);
              }
            }}
          >
            {step === 1 ? 'Cancelar' : 'Atrás'}
          </Button>

          {step === 1 && (
            <Button
              type="button"
              size="sm"
              onClick={() => setStep(2)}
              disabled={!canStepOne}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Continuar
            </Button>
          )}
          {step === 2 && (
            <Button
              type="button"
              size="sm"
              onClick={() => setStep(3)}
              disabled={!canStepTwo}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Continuar
            </Button>
          )}
          {step === 3 && (
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCreate()}
              disabled={submitting}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              {submitting ? 'Creando...' : 'Crear conteo'}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
