// frontend/src/features/warehouse/locations/components/LocationFormSheet.tsx

'use client';

import { useEffect, useRef, useState } from 'react';
import { Info, MapPin } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useWarehouses } from '@/features/warehouses/hooks/useWarehouses';
import { useLocationStore } from '../stores/location-store';
import type {
  LocationType,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';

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
  if (zone === 'Zona A') {
    return 'A01';
  }
  if (zone === 'Zona B') {
    return 'B01';
  }
  if (zone === 'Zona C') {
    return 'C01';
  }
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
  if (type === 'RACK') {
    const base = `${zonePrefix(zone)}-R${pad2(rack || '01')}-N`;
    const levels = inWarehouse
      .filter((location) => location.code.startsWith(base))
      .map((location) => Number(location.code.slice(base.length)))
      .filter((value) => Number.isFinite(value));
    return String(
      (levels.length > 0 ? Math.max(...levels) : 0) + 1
    ).padStart(2, '0');
  }
  if (type === 'FLOOR') {
    const base = `${zonePrefix(zone)}-P`;
    const levels = inWarehouse
      .filter((location) => location.code.startsWith(base))
      .map((location) => Number(location.code.slice(base.length)))
      .filter((value) => Number.isFinite(value));
    return String(
      (levels.length > 0 ? Math.max(...levels) : 0) + 1
    ).padStart(2, '0');
  }
  const base = type === 'DISPATCH' ? 'DES-' : 'ND-';
  const levels = inWarehouse
    .filter((location) => location.code.startsWith(base))
    .map((location) => Number(location.code.slice(base.length)))
    .filter((value) => Number.isFinite(value));
  return String(
    (levels.length > 0 ? Math.max(...levels) : 0) + 1
  ).padStart(2, '0');
}

export function LocationFormSheet({
  open,
  onOpenChange,
  mode,
  location,
}: Props) {
  const locations = useLocationStore((state) => state.locations);
  const addLocation = useLocationStore((state) => state.addLocation);
  const updateLocation = useLocationStore((state) => state.updateLocation);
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
  }, [location, locations, mode, open, warehouseList]);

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
    type === 'RACK'
      ? 'Nivel'
      : type === 'FLOOR'
        ? 'Piso'
        : 'Número';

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
    const input = {
      ...(matchedWh?.id ? { warehouseId: matchedWh.id } : {}),
      warehouseCode,
      warehouseCity: cityFor(warehouseCode),
      type,
      zone,
      rack: type === 'RACK' ? rack : '',
      level: level.trim(),
      code: trimmedCode,
      name,
      observations,
    };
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
      onOpenChange(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo guardar la ubicación.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <MapPin className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">
              {mode === 'edit' ? 'Editar ubicación' : 'Nueva ubicación'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {mode === 'edit'
                ? 'Actualiza la información del espacio físico de almacenamiento.'
                : 'Registra un espacio físico de almacenamiento.'}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Información de la ubicación
          </p>

          <div>
            <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Bodega<span className="ml-0.5 text-red-500">*</span>
            </p>
            <select
              value={warehouseCode}
              onChange={(event) => changeWarehouse(event.target.value)}
              className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {warehouseList.map((warehouse) => (
                <option key={warehouse.code} value={warehouse.code}>
                  {warehouse.city} — {warehouse.code}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                Tipo de ubicación<span className="ml-0.5 text-red-500">*</span>
              </p>
              <select
                value={type}
                onChange={(event) =>
                  changeType(event.target.value as LocationType)
                }
                className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                Zona<span className="ml-0.5 text-red-500">*</span>
              </p>
              <select
                value={zone}
                onChange={(event) => changeZone(event.target.value)}
                className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {ZONES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {type === 'RACK' && (
              <div>
                <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Rack<span className="ml-0.5 text-red-500">*</span>
                </p>
                <Input
                  value={rack}
                  onChange={(event) => changeRack(event.target.value)}
                  className="h-9 text-xs"
                  maxLength={4}
                />
              </div>
            )}
            <div className={type === 'RACK' ? '' : 'sm:col-span-2'}>
              <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                {levelLabel}
                <span className="ml-0.5 text-red-500">*</span>
              </p>
              <Input
                value={level}
                onChange={(event) => changeLevel(event.target.value)}
                className="h-9 text-xs"
                maxLength={4}
              />
            </div>
          </div>

          <div>
            <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Código de ubicación<span className="ml-0.5 text-red-500">*</span>
            </p>
            <Input
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setCodeTouched(true);
              }}
              className="h-9 font-mono text-xs"
              maxLength={40}
            />
            <p
              className={cn(
                'mt-1 text-[9px]',
                duplicate
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-gray-500 dark:text-slate-400'
              )}
            >
              {duplicate
                ? 'El código ya está registrado en esta bodega.'
                : 'El código debe ser único dentro de la bodega.'}
            </p>
          </div>

          <div>
            <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Nombre descriptivo (opcional)
            </p>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Rack de sillas de oficina"
              className="h-9 text-xs"
              maxLength={120}
            />
          </div>

          <div>
            <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Observaciones (opcional)
            </p>
            <Textarea
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              rows={2}
              className="text-xs"
              maxLength={500}
            />
          </div>

          <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {mode === 'edit'
              ? 'Los cambios actualizan únicamente la información de la ubicación. Las existencias no se modifican desde este formulario.'
              : 'La ubicación se creará en estado Activa y sin existencias. El inventario podrá asignarse mediante los movimientos correspondientes.'}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => void handleSubmit()}
            disabled={!canSubmit || submitting}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            {submitting
              ? 'Guardando...'
              : mode === 'edit'
                ? 'Guardar cambios'
                : 'Crear ubicación'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
