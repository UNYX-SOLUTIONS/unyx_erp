'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Info, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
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
import { useWarehouses } from '@/features/warehouses/hooks/useWarehouses';
import { useLocationStore } from '../stores/location-store';
import { useRackLayoutStore } from '../stores/rack-layout-store';
import type {
  LocationType,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';
import {
  getLocationDimensions,
  normalizeRackCode,
  rackMetaKey,
  sortRackLevels,
  type RackLevelMeta,
  type RackMeta,
} from '../utils/rack-meta';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  location?: WarehouseLocationItem | null;
}

const FALLBACK_WAREHOUSES = [
  { id: '', code: 'GYE', city: 'Guayaquil' },
  { id: '', code: 'UIO', city: 'Quito' },
  { id: '', code: 'CUE', city: 'Cuenca' },
];

const ZONES = ['Zona A', 'Zona B', 'Zona C', 'Despacho', 'Especial'];

const TYPE_OPTIONS: Array<{ value: LocationType; label: string }> = [
  { value: 'RACK', label: 'Rack' },
  { value: 'FLOOR', label: 'Almacenamiento en piso' },
  { value: 'DISPATCH', label: 'Despacho' },
  { value: 'UNAVAILABLE', label: 'No disponibles' },
];

function pad2(value: string): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return value.trim() || '01';
  }
  return String(Math.trunc(numeric)).padStart(2, '0');
}

function zonePrefix(zone: string): string {
  if (zone === 'Zona A') return 'A01';
  if (zone === 'Zona B') return 'B01';
  if (zone === 'Zona C') return 'C01';
  return 'A01';
}

function buildCode(
  type: LocationType,
  zone: string,
  rack: string,
  level: string
): string {
  const prefix = zonePrefix(zone);
  const normalizedRack = pad2(rack || '01');
  const normalizedLevel = pad2(level || '01');
  if (type === 'RACK') {
    return `${prefix}-R${normalizedRack}-N${normalizedLevel}`;
  }
  if (type === 'FLOOR') {
    return `${prefix}-P${normalizedLevel}`;
  }
  if (type === 'DISPATCH') {
    return `DES-${normalizedLevel}`;
  }
  return `ND-${normalizedLevel}`;
}

function computeNextLevel(
  locations: WarehouseLocationItem[],
  warehouseCode: string,
  type: LocationType,
  zone: string,
  rack: string
): string {
  const inWarehouse = locations.filter(
    (location) => location.warehouseCode === warehouseCode
  );
  const extractor = (base: string) =>
    inWarehouse
      .filter((location) => location.code.startsWith(base))
      .map((location) => Number(location.code.slice(base.length)))
      .filter((value) => Number.isFinite(value));

  if (type === 'RACK') {
    const levels = extractor(`${zonePrefix(zone)}-R${pad2(rack || '01')}-N`);
    return String((levels.length > 0 ? Math.max(...levels) : 0) + 1).padStart(
      2,
      '0'
    );
  }
  if (type === 'FLOOR') {
    const levels = extractor(`${zonePrefix(zone)}-P`);
    return String((levels.length > 0 ? Math.max(...levels) : 0) + 1).padStart(
      2,
      '0'
    );
  }
  const levels = extractor(type === 'DISPATCH' ? 'DES-' : 'ND-');
  return String((levels.length > 0 ? Math.max(...levels) : 0) + 1).padStart(
    2,
    '0'
  );
}

function FieldLabel({
  htmlFor,
  children,
  required,
}: {
  htmlFor?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-slate-200"
    >
      {children}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
  );
}

const fieldClass =
  'h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

export function LocationFormSheet({
  open,
  onOpenChange,
  mode,
  location,
}: Props) {
  const locations = useLocationStore((state) => state.locations);
  const addLocation = useLocationStore((state) => state.addLocation);
  const updateLocation = useLocationStore((state) => state.updateLocation);
  const rackMetas = useRackLayoutStore((state) => state.racks);
  const upsertRack = useRackLayoutStore((state) => state.upsertRack);
  const warehousesQuery = useWarehouses({ page: 1, limit: 100, status: 'ACTIVE' });
  const warehouseList =
    warehousesQuery.data?.data.items && warehousesQuery.data.data.items.length > 0
      ? warehousesQuery.data.data.items.map((w) => ({
          id: w.id,
          code: w.code,
          city: w.city || w.name,
        }))
      : FALLBACK_WAREHOUSES;
  const initializedRef = useRef<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const cityFor = (targetCode: string): string =>
    warehouseList.find((w) => w.code === targetCode)?.city ?? 'Guayaquil';

  const [warehouseCode, setWarehouseCode] = useState('GYE');
  const [type, setType] = useState<LocationType>('RACK');
  const [zone, setZone] = useState('Zona A');
  const [rack, setRack] = useState('01');
  const [level, setLevel] = useState('03');
  const [code, setCode] = useState('A01-R01-N03');
  const [codeTouched, setCodeTouched] = useState(false);
  const [name, setName] = useState('');
  const [observations, setObservations] = useState('');
  const [dimWidth, setDimWidth] = useState(4);
  const [dimDepth, setDimDepth] = useState(1.5);
  const [dimHeight, setDimHeight] = useState(1);
  const [dimMaxWeight, setDimMaxWeight] = useState(500);
  const [dimOccupancyLimit, setDimOccupancyLimit] = useState(100);

  useEffect(() => {
    if (!open) {
      initializedRef.current = null;
      return;
    }
    const key = `${mode}-${location?.id ?? 'new'}`;
    if (initializedRef.current === key) {
      return;
    }
    initializedRef.current = key;
    if (mode === 'edit' && location) {
      setWarehouseCode(location.warehouseCode);
      setType(location.type);
      setZone(location.zone);
      setRack(location.rack || '01');
      setLevel(location.level || '01');
      setCode(location.code);
      setCodeTouched(true);
      setName(location.name);
      setObservations(location.observations);
      const storedMeta =
        location.type === 'RACK' && location.rack
          ? rackMetas[
              rackMetaKey(
                location.warehouseCode,
                location.zone,
                location.rack
              )
            ]
          : undefined;
      const dims = getLocationDimensions(location, storedMeta ?? null);
      setDimWidth(dims.width);
      setDimDepth(dims.depth);
      setDimHeight(dims.height);
      setDimMaxWeight(dims.maxWeight);
      setDimOccupancyLimit(dims.occupancyLimit);
      return;
    }
    const defaultCode = warehouseList[0]?.code ?? 'GYE';
    const nextLevel = computeNextLevel(
      locations,
      defaultCode,
      'RACK',
      'Zona A',
      '01'
    );
    setWarehouseCode(defaultCode);
    setType('RACK');
    setZone('Zona A');
    setRack('01');
    setLevel(nextLevel);
    setCode(buildCode('RACK', 'Zona A', '01', nextLevel));
    setCodeTouched(false);
    setName('');
    setObservations('');
    setDimWidth(4);
    setDimDepth(1.5);
    setDimHeight(1);
    setDimMaxWeight(500);
    setDimOccupancyLimit(100);
  }, [location, locations, mode, open, rackMetas, warehouseList]);

  const zoneOptions = useMemo(() => {
    const zones = new Set<string>(ZONES);
    for (const candidate of locations) {
      if (candidate.warehouseCode === warehouseCode && candidate.zone?.trim()) {
        zones.add(candidate.zone.trim());
      }
    }
    if (location?.zone?.trim()) {
      zones.add(location.zone.trim());
    }
    return Array.from(zones);
  }, [locations, location?.zone, warehouseCode]);

  const trimmedCode = code.trim().toUpperCase();
  const duplicate = locations.some(
    (candidate) =>
      candidate.id !== location?.id &&
      candidate.warehouseCode === warehouseCode &&
      candidate.code.toUpperCase() === trimmedCode
  );
  const canSubmit =
    Boolean(trimmedCode) &&
    Boolean(level.trim()) &&
    (type !== 'RACK' || Boolean(rack.trim())) &&
    !duplicate;
  const levelLabel =
    type === 'RACK' ? 'Nivel' : type === 'FLOOR' ? 'Piso' : 'Número';

  const changeWarehouse = (nextWarehouse: string) => {
    setWarehouseCode(nextWarehouse);
    if (mode === 'create') {
      const nextLevel = computeNextLevel(
        locations,
        nextWarehouse,
        type,
        zone,
        rack
      );
      setLevel(nextLevel);
      setCode(buildCode(type, zone, rack, nextLevel));
      setCodeTouched(false);
    } else if (!codeTouched) {
      setCode(buildCode(type, zone, rack, level));
    }
  };

  const changeType = (nextType: LocationType) => {
    setType(nextType);
    const effectiveRack = nextType === 'RACK' ? rack || '01' : rack;
    if (nextType === 'RACK' && !rack) {
      setRack('01');
    }
    if (mode === 'create') {
      const nextLevel = computeNextLevel(
        locations,
        warehouseCode,
        nextType,
        zone,
        effectiveRack
      );
      setLevel(nextLevel);
      setCode(buildCode(nextType, zone, effectiveRack, nextLevel));
      setCodeTouched(false);
    } else if (!codeTouched) {
      setCode(buildCode(nextType, zone, effectiveRack, level));
    }
  };

  const changeZone = (nextZone: string) => {
    setZone(nextZone);
    if (mode === 'create') {
      const nextLevel = computeNextLevel(
        locations,
        warehouseCode,
        type,
        nextZone,
        rack
      );
      setLevel(nextLevel);
      setCode(buildCode(type, nextZone, rack, nextLevel));
      setCodeTouched(false);
    } else if (!codeTouched) {
      setCode(buildCode(type, nextZone, rack, level));
    }
  };

  const changeRack = (nextRack: string) => {
    setRack(nextRack);
    if (mode === 'create') {
      const nextLevel = computeNextLevel(
        locations,
        warehouseCode,
        type,
        zone,
        nextRack
      );
      setLevel(nextLevel);
      setCode(buildCode(type, zone, nextRack, nextLevel));
      setCodeTouched(false);
    } else if (!codeTouched) {
      setCode(buildCode(type, zone, nextRack, level));
    }
  };

  const changeLevel = (nextLevel: string) => {
    setLevel(nextLevel);
    if (!codeTouched) {
      setCode(buildCode(type, zone, rack, nextLevel));
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit || submitting) {
      if (duplicate) {
        toast.error('El código de ubicación ya existe en esta bodega.');
      }
      return;
    }
    const matchedWh = warehouseList.find((w) => w.code === warehouseCode);
    const normalizedRack =
      type === 'RACK' ? normalizeRackCode(rack) : '';
    const input = {
      ...(matchedWh?.id ? { warehouseId: matchedWh.id } : {}),
      warehouseCode,
      warehouseCity: cityFor(warehouseCode),
      type,
      zone,
      rack: normalizedRack,
      level: level.trim(),
      code: trimmedCode,
      name,
      observations,
    };
    const slots =
      locations.filter(
        (candidate) =>
          candidate.id !== location?.id &&
          candidate.type === 'RACK' &&
          candidate.warehouseCode === warehouseCode &&
          candidate.zone === zone &&
          normalizeRackCode(candidate.rack) === normalizedRack &&
          candidate.level.trim() === level.trim()
      ).length + 1;
    setSubmitting(true);
    try {
      if (mode === 'edit' && location) {
        await updateLocation(location.id, input);
        toast.success('Ubicación actualizada correctamente.');
      } else {
        const created = await addLocation(input);
        toast.success('Ubicación creada correctamente', {
          description: `La ubicación ${created.code} ha sido registrada en la bodega ${created.warehouseCity} — ${created.warehouseCode}.`,
        });
      }
      if (type === 'RACK' && normalizedRack) {
        const metaKey = rackMetaKey(warehouseCode, zone, normalizedRack);
        const existingMeta = rackMetas[metaKey];
        const levelValue = level.trim() || '01';
        const levelConfig: RackLevelMeta = {
          level: levelValue,
          height: dimHeight > 0 ? dimHeight : 1,
          maxWeight: Math.max(0, dimMaxWeight),
          occupancyLimit: Math.min(
            100,
            Math.max(1, dimOccupancyLimit)
          ),
          slots,
        };
        const levels = sortRackLevels(
          [
            ...(existingMeta?.levels.filter(
              (candidate) => candidate.level !== levelValue
            ) ?? []),
            levelConfig,
          ],
          true
        );
        const widthValue = dimWidth > 0 ? dimWidth : 4;
        const depthValue = dimDepth > 0 ? dimDepth : 1.5;
        const meta: RackMeta = existingMeta
          ? {
              ...existingMeta,
              width: widthValue,
              depth: depthValue,
              levels,
            }
          : {
              key: metaKey,
              warehouseCode,
              zone,
              rack: normalizedRack,
              name: name.trim(),
              observations: observations.trim(),
              status: 'ACTIVE',
              width: widthValue,
              depth: depthValue,
              levels,
              layout: { x: 50, y: 50, rotation: 0 },
            };
        upsertRack(meta);
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo guardar la ubicación.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
              <MapPin className="h-5 w-5" />
            </span>
            <div>
              <SheetTitle className="text-xl">
                {mode === 'edit' ? 'Editar ubicación' : 'Nueva ubicación'}
              </SheetTitle>
              <SheetDescription className="text-sm">
                {mode === 'edit'
                  ? 'Actualiza la información del espacio físico de almacenamiento.'
                  : 'Registra un espacio físico de almacenamiento en tu bodega.'}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-3 dark:border-blue-500/30 dark:bg-blue-500/10">
            <div>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
                Código de la ubicación
              </p>
              <p className="mt-0.5 font-mono text-base font-semibold text-blue-900 dark:text-blue-100">
                {trimmedCode || '—'}
              </p>
            </div>
            <span className="rounded-full border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-700 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300">
              {TYPE_OPTIONS.find((option) => option.value === type)?.label}
            </span>
          </div>

          <section className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Ubicación física
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="location-warehouse" required>
                  Bodega
                </FieldLabel>
                <select
                  id="location-warehouse"
                  value={warehouseCode}
                  onChange={(event) => changeWarehouse(event.target.value)}
                  className={fieldClass}
                >
                  {warehouseList.map((warehouse) => (
                    <option key={warehouse.code} value={warehouse.code}>
                      {warehouse.city} — {warehouse.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="location-type" required>
                  Tipo de ubicación
                </FieldLabel>
                <select
                  id="location-type"
                  value={type}
                  onChange={(event) =>
                    changeType(event.target.value as LocationType)
                  }
                  className={fieldClass}
                >
                  {TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="location-zone" required>
                  Zona
                </FieldLabel>
                <select
                  id="location-zone"
                  value={zone}
                  onChange={(event) => changeZone(event.target.value)}
                  className={fieldClass}
                >
                  {zoneOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              {type === 'RACK' && (
                <div>
                  <FieldLabel htmlFor="location-rack" required>
                    Rack
                  </FieldLabel>
                  <Input
                    id="location-rack"
                    value={rack}
                    onChange={(event) => changeRack(event.target.value)}
                    className="h-10 text-sm"
                    maxLength={4}
                  />
                </div>
              )}
              <div className={type === 'RACK' ? '' : 'sm:col-span-2'}>
                <FieldLabel htmlFor="location-level" required>
                  {levelLabel}
                </FieldLabel>
                <Input
                  id="location-level"
                  value={level}
                  onChange={(event) => changeLevel(event.target.value)}
                  className="h-10 text-sm"
                  maxLength={4}
                />
              </div>
            </div>
          </section>

          {type === 'RACK' && (
            <section className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Dimensiones útiles
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="location-width" required>
                    Ancho (m)
                  </FieldLabel>
                  <Input
                    id="location-width"
                    type="number"
                    min={0.5}
                    max={12}
                    step={0.1}
                    value={dimWidth}
                    onChange={(event) =>
                      setDimWidth(Number(event.target.value) || 0)
                    }
                    className="h-10 text-sm"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="location-depth" required>
                    Profundidad (m)
                  </FieldLabel>
                  <Input
                    id="location-depth"
                    type="number"
                    min={0.5}
                    max={6}
                    step={0.1}
                    value={dimDepth}
                    onChange={(event) =>
                      setDimDepth(Number(event.target.value) || 0)
                    }
                    className="h-10 text-sm"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="location-height" required>
                    Altura útil (m)
                  </FieldLabel>
                  <Input
                    id="location-height"
                    type="number"
                    min={0.1}
                    max={5}
                    step={0.05}
                    value={dimHeight}
                    onChange={(event) =>
                      setDimHeight(Number(event.target.value) || 0)
                    }
                    className="h-10 text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-3 text-sm dark:border-blue-500/30 dark:bg-blue-500/10">
                <span className="text-gray-600 dark:text-slate-300">
                  Capacidad volumétrica calculada automáticamente
                </span>
                <span className="font-semibold text-blue-700 dark:text-blue-200">
                  {Number(
                    (
                      Math.max(0, dimWidth) *
                      Math.max(0, dimDepth) *
                      Math.max(0, dimHeight)
                    ).toFixed(2)
                  )}{' '}
                  m³
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="location-max-weight">
                    Peso máximo soportado (kg)
                  </FieldLabel>
                  <Input
                    id="location-max-weight"
                    type="number"
                    min={0}
                    step={10}
                    value={dimMaxWeight}
                    onChange={(event) =>
                      setDimMaxWeight(Number(event.target.value) || 0)
                    }
                    className="h-10 text-sm"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="location-occupancy-limit">
                    Límite operativo de ocupación (%)
                  </FieldLabel>
                  <Input
                    id="location-occupancy-limit"
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={dimOccupancyLimit}
                    onChange={(event) =>
                      setDimOccupancyLimit(
                        Math.min(
                          100,
                          Math.max(1, Number(event.target.value) || 1)
                        )
                      )
                    }
                    className="h-10 text-sm"
                  />
                </div>
              </div>
            </section>
          )}

          <section className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Identificación
            </p>
            <div>
              <FieldLabel htmlFor="location-code" required>
                Código de ubicación
              </FieldLabel>
              <Input
                id="location-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setCodeTouched(true);
                }}
                className="h-10 font-mono text-sm"
                maxLength={40}
              />
              <p
                className={cn(
                  'mt-1.5 text-xs',
                  duplicate
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-gray-500 dark:text-slate-400'
                )}
              >
                {duplicate
                  ? 'El código ya está registrado en esta bodega.'
                  : 'Se genera automáticamente según la zona, rack y nivel. Puedes personalizarlo.'}
              </p>
            </div>
            <div>
              <FieldLabel htmlFor="location-name">
                Nombre descriptivo (opcional)
              </FieldLabel>
              <Input
                id="location-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ej. Rack de sillas de oficina"
                className="h-10 text-sm"
                maxLength={120}
              />
            </div>
            <div>
              <FieldLabel htmlFor="location-observations">
                Observaciones (opcional)
              </FieldLabel>
              <Textarea
                id="location-observations"
                value={observations}
                onChange={(event) => setObservations(event.target.value)}
                rows={3}
                className="text-sm"
                maxLength={500}
              />
            </div>
          </section>

          <p className="flex items-start gap-2.5 rounded-lg border border-gray-200 bg-gray-50/70 px-4 py-3 text-sm text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
            {mode === 'edit'
              ? 'Los cambios actualizan únicamente la información de la ubicación. Las existencias no se modifican desde este formulario.'
              : 'La ubicación se creará en estado Activa y sin existencias. El inventario podrá asignarse mediante los movimientos correspondientes.'}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-4 dark:border-slate-800">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-10 text-sm"
          >
            Cancelar
          </Button>
          <Button
            onClick={() => void handleSubmit()}
            disabled={!canSubmit || submitting}
            className="h-10 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            {submitting
              ? 'Guardando...'
              : mode === 'edit'
                ? 'Guardar cambios'
                : 'Crear ubicación'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
