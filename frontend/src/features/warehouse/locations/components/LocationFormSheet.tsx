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
  buildRackLocationCode,
  findFreeLayoutPosition,
  formatRackLabel,
  getLocationDimensions,
  getZonePrefix,
  normalizeRackCode,
  rackMetaKey,
  sortRackLevels,
  type RackLevelMeta,
  type RackMeta,
} from '../utils/rack-meta';
import { getLocationOccupancy } from '../utils/occupancy';
import { RackFrontalEditor } from './RackFrontalEditor';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  location?: WarehouseLocationItem | null;
  defaultWarehouseCode?: string | null;
  defaultZone?: string | null;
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

const numberFormatter = new Intl.NumberFormat('es-EC');

function defaultCreateRackLevels(): RackLevelMeta[] {
  return [
    { level: '01', height: 1.2, maxWeight: 500, occupancyLimit: 100, slots: 1 },
    { level: '02', height: 1, maxWeight: 500, occupancyLimit: 100, slots: 1 },
    { level: '03', height: 0.8, maxWeight: 400, occupancyLimit: 100, slots: 1 },
    { level: '04', height: 0.6, maxWeight: 300, occupancyLimit: 100, slots: 1 },
  ];
}

function nextRackCodeForZone(
  locations: WarehouseLocationItem[],
  warehouseCode: string,
  zone: string
): string {
  let max = 0;
  for (const loc of locations) {
    if (
      loc.warehouseCode === warehouseCode &&
      loc.zone === zone &&
      loc.type === 'RACK' &&
      loc.rack
    ) {
      const numeric = Number(normalizeRackCode(loc.rack).replace(/\D/g, ''));
      if (Number.isFinite(numeric) && numeric > max) {
        max = numeric;
      }
    }
  }
  return String(max + 1).padStart(2, '0');
}

export function LocationFormSheet({
  open,
  onOpenChange,
  mode,
  location,
  defaultWarehouseCode,
  defaultZone,
}: Props) {
  const locations = useLocationStore((state) => state.locations);
  const addLocation = useLocationStore((state) => state.addLocation);
  const updateLocation = useLocationStore((state) => state.updateLocation);
  const deactivateLocation = useLocationStore(
    (state) => state.deactivateLocation
  );
  const reactivateLocation = useLocationStore(
    (state) => state.reactivateLocation
  );
  const rackMetas = useRackLayoutStore((state) => state.racks);
  const saveLayout = useRackLayoutStore((state) => state.saveLayout);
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
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [statusReason, setStatusReason] = useState('');
  const [rackLevels, setRackLevels] = useState<RackLevelMeta[]>(
    defaultCreateRackLevels()
  );
  const [rackCodeTouched, setRackCodeTouched] = useState(false);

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
      setRackCodeTouched(true);
      setName(location.name);
      setObservations(location.observations);
      setStatus(location.status);
      setStatusReason('');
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
    const preferredWarehouse =
      defaultWarehouseCode &&
      defaultWarehouseCode !== 'all' &&
      warehouseList.some((w) => w.code === defaultWarehouseCode)
        ? defaultWarehouseCode
        : warehouseList[0]?.code ?? 'GYE';
    const preferredZone =
      defaultZone && defaultZone !== 'all' ? defaultZone : 'Zona A';
    const suggestedRack = nextRackCodeForZone(
      locations,
      preferredWarehouse,
      preferredZone
    );
    const nextLevel = computeNextLevel(
      locations,
      preferredWarehouse,
      'RACK',
      preferredZone,
      suggestedRack
    );
    setWarehouseCode(preferredWarehouse);
    setType('RACK');
    setZone(preferredZone);
    setRack(suggestedRack);
    setLevel(nextLevel);
    setCode(buildCode('RACK', preferredZone, suggestedRack, nextLevel));
    setCodeTouched(false);
    setRackCodeTouched(false);
    setName('');
    setObservations('');
    setDimWidth(4);
    setDimDepth(1.5);
    setDimHeight(1);
    setDimMaxWeight(500);
    setDimOccupancyLimit(100);
    setStatus('ACTIVE');
    setStatusReason('');
    setRackLevels(defaultCreateRackLevels());
  }, [
    defaultWarehouseCode,
    defaultZone,
    location,
    locations,
    mode,
    open,
    rackMetas,
    warehouseList,
  ]);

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

  const isMultiLevelRackCreate = mode === 'create' && type === 'RACK';
  const rackPrefix = useMemo(
    () => getZonePrefix(zone, locations, warehouseCode),
    [locations, warehouseCode, zone]
  );
  const normalizedRackInput = normalizeRackCode(rack);
  const existingCodesInWarehouse = useMemo(
    () =>
      new Set(
        locations
          .filter((candidate) => candidate.warehouseCode === warehouseCode)
          .map((candidate) => candidate.code.toUpperCase())
      ),
    [locations, warehouseCode]
  );

  const generatedRackSlots = useMemo(() => {
    if (!isMultiLevelRackCreate || !normalizedRackInput) {
      return [];
    }
    const sorted = sortRackLevels(rackLevels, true);
    const items: Array<{
      level: string;
      slotIndex: number;
      slotCount: number;
      code: string;
      name: string;
      exists: boolean;
    }> = [];
    for (const lvl of sorted) {
      const slotCount = Math.max(1, Math.trunc(lvl.slots));
      for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
        const slotCode = buildRackLocationCode(
          rackPrefix,
          normalizedRackInput,
          lvl.level,
          slotCount > 1 ? slotIndex : null,
          slotCount
        );
        const slotName =
          slotCount > 1
            ? `Nivel ${lvl.level} · Posición ${String.fromCharCode(65 + slotIndex)}`
            : `Nivel ${lvl.level}`;
        items.push({
          level: lvl.level,
          slotIndex,
          slotCount,
          code: slotCode,
          name: slotName,
          exists: existingCodesInWarehouse.has(slotCode.toUpperCase()),
        });
      }
    }
    return items;
  }, [
    existingCodesInWarehouse,
    isMultiLevelRackCreate,
    normalizedRackInput,
    rackLevels,
    rackPrefix,
  ]);

  const newRackSlots = useMemo(
    () => generatedRackSlots.filter((slot) => !slot.exists),
    [generatedRackSlots]
  );
  const rackTotalLevelsHeight = rackLevels.reduce(
    (sum, lvl) => sum + Math.max(0, lvl.height),
    0
  );
  const rackTotalCapacity =
    Math.max(0, dimWidth) * Math.max(0, dimDepth) * rackTotalLevelsHeight;
  const rackDimsValid =
    dimWidth > 0 &&
    dimWidth <= 12 &&
    dimDepth > 0 &&
    dimDepth <= 6 &&
    rackLevels.length > 0 &&
    rackLevels.every(
      (lvl) =>
        lvl.height > 0 &&
        lvl.maxWeight >= 0 &&
        lvl.occupancyLimit > 0 &&
        lvl.occupancyLimit <= 100 &&
        lvl.slots >= 1
    );

  const trimmedCode = code.trim().toUpperCase();
  const duplicate = locations.some(
    (candidate) =>
      candidate.id !== location?.id &&
      candidate.warehouseCode === warehouseCode &&
      candidate.code.toUpperCase() === trimmedCode
  );
  const canSubmit = isMultiLevelRackCreate
    ? Boolean(normalizedRackInput) && rackDimsValid && newRackSlots.length > 0
    : Boolean(trimmedCode) &&
      Boolean(level.trim()) &&
      (type !== 'RACK' || Boolean(rack.trim())) &&
      !duplicate;
  const levelLabel =
    type === 'RACK' ? 'Nivel' : type === 'FLOOR' ? 'Piso' : 'Número';

  const addRackLevel = () => {
    const maxLevel = rackLevels.reduce((max, lvl) => {
      const numeric = Number(lvl.level);
      return Number.isFinite(numeric) && numeric > max ? numeric : max;
    }, 0);
    setRackLevels((current) => [
      ...current,
      {
        level: String(maxLevel + 1).padStart(2, '0'),
        height: 1,
        maxWeight: 500,
        occupancyLimit: 100,
        slots: 1,
      },
    ]);
  };

  const updateRackLevel = (
    levelCode: string,
    patch: Partial<RackLevelMeta>
  ) => {
    setRackLevels((current) =>
      current.map((lvl) =>
        lvl.level === levelCode ? { ...lvl, ...patch } : lvl
      )
    );
  };

  const removeRackLevel = (levelCode: string) => {
    setRackLevels((current) =>
      current.filter((lvl) => lvl.level !== levelCode)
    );
  };

  const changeWarehouse = (nextWarehouse: string) => {
    setWarehouseCode(nextWarehouse);
    if (mode === 'create') {
      const effectiveRack =
        type === 'RACK' && !rackCodeTouched
          ? nextRackCodeForZone(locations, nextWarehouse, zone)
          : rack;
      if (type === 'RACK' && !rackCodeTouched) {
        setRack(effectiveRack);
      }
      const nextLevel = computeNextLevel(
        locations,
        nextWarehouse,
        type,
        zone,
        effectiveRack
      );
      setLevel(nextLevel);
      setCode(buildCode(type, zone, effectiveRack, nextLevel));
      setCodeTouched(false);
    } else if (!codeTouched) {
      setCode(buildCode(type, zone, rack, level));
    }
  };

  const changeType = (nextType: LocationType) => {
    setType(nextType);
    const effectiveRack =
      nextType === 'RACK'
        ? mode === 'create' && !rackCodeTouched
          ? nextRackCodeForZone(locations, warehouseCode, zone)
          : rack || '01'
        : rack;
    if (nextType === 'RACK') {
      setRack(effectiveRack);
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
      const effectiveRack =
        type === 'RACK' && !rackCodeTouched
          ? nextRackCodeForZone(locations, warehouseCode, nextZone)
          : rack;
      if (type === 'RACK' && !rackCodeTouched) {
        setRack(effectiveRack);
      }
      const nextLevel = computeNextLevel(
        locations,
        warehouseCode,
        type,
        nextZone,
        effectiveRack
      );
      setLevel(nextLevel);
      setCode(buildCode(type, nextZone, effectiveRack, nextLevel));
      setCodeTouched(false);
    } else if (!codeTouched) {
      setCode(buildCode(type, nextZone, rack, level));
    }
  };

  const changeRack = (nextRack: string) => {
    setRack(nextRack.toUpperCase());
    setRackCodeTouched(true);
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

  const editOccupancy = useMemo(() => {
    if (mode !== 'edit' || !location) {
      return null;
    }
    const metaKey =
      location.type === 'RACK' && location.rack
        ? rackMetaKey(location.warehouseCode, location.zone, location.rack)
        : '';
    const meta = metaKey ? rackMetas[metaKey] ?? null : null;
    return getLocationOccupancy(location, meta);
  }, [location, mode, rackMetas]);

  const handleSubmit = async () => {
    if (!canSubmit || submitting) {
      if (isMultiLevelRackCreate && newRackSlots.length === 0) {
        toast.error(
          'Todas las ubicaciones generadas para este rack ya existen en la bodega.'
        );
      } else if (duplicate) {
        toast.error('El código de ubicación ya existe en esta bodega.');
      }
      return;
    }

    const matchedWh = warehouseList.find((w) => w.code === warehouseCode);

    if (isMultiLevelRackCreate) {
      const normalizedRack = normalizedRackInput;
      const widthValue = dimWidth > 0 ? dimWidth : 4;
      const depthValue = dimDepth > 0 ? dimDepth : 1.5;
      setSubmitting(true);
      try {
        let createdCount = 0;
        for (const slot of newRackSlots) {
          const levelConfig = rackLevels.find(
            (level) => level.level === slot.level
          );
          const slotCount = Math.max(1, levelConfig?.slots ?? 1);
          await addLocation({
            ...(matchedWh?.id ? { warehouseId: matchedWh.id } : {}),
            warehouseCode,
            warehouseCity: cityFor(warehouseCode),
            type: 'RACK',
            zone,
            rack: normalizedRack,
            level: slot.level,
            code: slot.code,
            name: name.trim() ? `${name.trim()} · ${slot.name}` : slot.name,
            observations: observations.trim(),
            widthM: Number((widthValue / slotCount).toFixed(2)),
            depthM: depthValue,
            heightM: levelConfig?.height ?? 1,
            maxWeightKg: levelConfig?.maxWeight ?? 500,
            occupancyLimitPct: levelConfig?.occupancyLimit ?? 100,
          });
          createdCount += 1;
        }

        const metaKey = rackMetaKey(warehouseCode, zone, normalizedRack);
        const existingMeta = rackMetas[metaKey];
        const mergedLevelsMap = new Map<string, RackLevelMeta>();
        for (const existingLvl of existingMeta?.levels ?? []) {
          mergedLevelsMap.set(existingLvl.level, existingLvl);
        }
        for (const lvl of rackLevels) {
          mergedLevelsMap.set(lvl.level, lvl);
        }
        const mergedLevels = sortRackLevels(
          Array.from(mergedLevelsMap.values()),
          true
        );
        const sameZoneMetas = Object.values(rackMetas).filter(
          (candidate) =>
            candidate.warehouseCode === warehouseCode &&
            candidate.zone === zone &&
            candidate.key !== metaKey
        );
        const layout =
          existingMeta?.layout ??
          findFreeLayoutPosition(sameZoneMetas, widthValue, depthValue);

        const meta: RackMeta = {
          key: metaKey,
          warehouseCode,
          zone,
          rack: normalizedRack,
          name: name.trim() || existingMeta?.name || '',
          observations: observations.trim() || existingMeta?.observations || '',
          status: existingMeta?.status ?? 'ACTIVE',
          width: widthValue,
          depth: depthValue,
          levels: mergedLevels,
          layout,
        };
        await saveLayout(warehouseCode, [meta]);

        toast.success('Rack creado correctamente.', {
          description: `Rack ${formatRackLabel(normalizedRack)} · ${createdCount} ${
            createdCount === 1 ? 'ubicación registrada' : 'ubicaciones registradas'
          } en ${cityFor(warehouseCode)} — ${warehouseCode}.`,
        });
        onOpenChange(false);
      } catch (error) {
        toast.error(
          getApiErrorMessage(error, 'No se pudo registrar el rack.')
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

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
      ...(type === 'RACK'
        ? {
            widthM: dimWidth > 0 ? Number(dimWidth.toFixed(2)) : null,
            depthM: dimDepth > 0 ? Number(dimDepth.toFixed(2)) : null,
            heightM: dimHeight > 0 ? Number(dimHeight.toFixed(2)) : null,
            maxWeightKg: Math.max(0, dimMaxWeight),
            occupancyLimitPct: Math.min(
              100,
              Math.max(1, dimOccupancyLimit)
            ),
          }
        : {}),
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
        if (location.status !== status) {
          const reason =
            statusReason.trim() || 'Cambio de estado desde edición de ubicación';
          if (status === 'INACTIVE') {
            await deactivateLocation(location.id, reason);
            toast.success('Ubicación actualizada y desactivada correctamente.');
          } else {
            await reactivateLocation(location.id, reason);
            toast.success('Ubicación actualizada y reactivada correctamente.');
          }
        } else {
          toast.success('Ubicación actualizada correctamente.');
        }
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
        await saveLayout(warehouseCode, [meta]);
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
                {mode === 'edit' && location
                  ? `${location.warehouseCity} — ${location.warehouseCode} / ${location.zone}${
                      location.rack ? ` / Rack ${location.rack}` : ''
                    }${location.level ? ` / Nivel ${location.level}` : ''}`
                  : isMultiLevelRackCreate
                    ? `${cityFor(warehouseCode)} — ${warehouseCode} / ${zone}`
                    : 'Registra un espacio físico de almacenamiento en tu bodega.'}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {!isMultiLevelRackCreate && (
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
          )}

          <section className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              {isMultiLevelRackCreate
                ? '1. Información general'
                : 'Ubicación física'}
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
                    {isMultiLevelRackCreate ? 'Código del rack' : 'Rack'}
                  </FieldLabel>
                  <Input
                    id="location-rack"
                    value={rack}
                    onChange={(event) => changeRack(event.target.value)}
                    className="h-10 text-sm"
                    maxLength={10}
                  />
                  {isMultiLevelRackCreate && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                      Se mostrará como{' '}
                      <span className="font-mono font-medium">
                        {formatRackLabel(normalizedRackInput || '01')}
                      </span>
                      .
                    </p>
                  )}
                </div>
              )}
              {!isMultiLevelRackCreate && (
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
              )}
              {isMultiLevelRackCreate && (
                <>
                  <div className="sm:col-span-2">
                    <FieldLabel htmlFor="location-name">
                      Nombre descriptivo (opcional)
                    </FieldLabel>
                    <Input
                      id="location-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Ej. Rack de sillas apilables"
                      className="h-10 text-sm"
                      maxLength={120}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <FieldLabel htmlFor="location-observations">
                      Observaciones (opcional)
                    </FieldLabel>
                    <Textarea
                      id="location-observations"
                      value={observations}
                      onChange={(event) => setObservations(event.target.value)}
                      rows={2}
                      placeholder="Notas adicionales sobre el rack o restricciones de carga..."
                      className="text-sm"
                      maxLength={500}
                    />
                  </div>
                </>
              )}
            </div>
          </section>

          {isMultiLevelRackCreate ? (
            <>
              <section className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  2. Dimensiones generales
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="location-width" required>
                      Ancho del rack (m)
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
                      Profundidad del rack (m)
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
                </div>
              </section>

              <RackFrontalEditor
                title="3. Editor frontal del rack"
                prefix={rackPrefix}
                rackCode={normalizedRackInput || '01'}
                rackWidth={dimWidth}
                levels={rackLevels}
                existingLocationCodes={existingCodesInWarehouse}
                onAddLevel={addRackLevel}
                onUpdateLevel={updateRackLevel}
                onRemoveLevel={removeRackLevel}
              />

              <section className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  4. Resumen automático
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Ubicaciones
                    </p>
                    <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                      {newRackSlots.length}
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Niveles
                    </p>
                    <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                      {rackLevels.length}
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Capacidad total
                    </p>
                    <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                      {Number(rackTotalCapacity.toFixed(2))}{' '}
                      <span className="text-sm font-medium text-gray-400">
                        m³
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Altura total
                    </p>
                    <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                      {Number(rackTotalLevelsHeight.toFixed(2))}{' '}
                      <span className="text-sm font-medium text-gray-400">
                        m
                      </span>
                    </p>
                  </div>
                </div>
                {generatedRackSlots.length > newRackSlots.length && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    {newRackSlots.length === 0
                      ? 'Todas las ubicaciones de este código de rack ya existen en esta bodega. Cambia el código del rack o agrega un nivel nuevo.'
                      : `${
                          generatedRackSlots.length - newRackSlots.length
                        } ubicaciones ya existen y se omitirán; se crearán ${
                          newRackSlots.length
                        } nuevas.`}
                  </p>
                )}
              </section>
            </>
          ) : (
            <>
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

              {mode === 'edit' && editOccupancy && (
                <section className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    Ocupación actual
                  </p>
                  <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700 dark:text-slate-200">
                      <span>
                        <strong className="font-semibold">
                          {editOccupancy.boxesCount}
                        </strong>{' '}
                        {editOccupancy.boxesCount === 1 ? 'caja' : 'cajas'}
                      </span>
                      <span className="text-gray-300 dark:text-slate-600">|</span>
                      <span>
                        <strong className="font-semibold">
                          {editOccupancy.stacksCount}
                        </strong>{' '}
                        {editOccupancy.stacksCount === 1
                          ? 'grupo apilado'
                          : 'grupos apilados'}
                      </span>
                      <span className="text-gray-300 dark:text-slate-600">|</span>
                      <span>
                        <strong className="font-semibold">
                          {editOccupancy.productsCount}
                        </strong>{' '}
                        {editOccupancy.productsCount === 1
                          ? 'producto individual'
                          : 'productos individuales'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                      <span>
                        <strong className="font-medium text-gray-700 dark:text-slate-200">
                          {numberFormatter.format(editOccupancy.totalUnits)}
                        </strong>{' '}
                        unidades totales
                      </span>
                      <span className="text-gray-300 dark:text-slate-600">|</span>
                      <span>
                        Volumen ocupado:{' '}
                        <strong className="font-medium text-gray-700 dark:text-slate-200">
                          {editOccupancy.usedVolume.toFixed(2)} m³
                        </strong>
                      </span>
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
                {mode === 'edit' && (
                  <>
                    <div>
                      <FieldLabel htmlFor="location-status">Estado</FieldLabel>
                      <select
                        id="location-status"
                        value={status}
                        onChange={(event) =>
                          setStatus(
                            event.target.value as 'ACTIVE' | 'INACTIVE'
                          )
                        }
                        className={fieldClass}
                      >
                        <option value="ACTIVE">Operativa</option>
                        <option value="INACTIVE">Inactiva</option>
                      </select>
                      {status === 'INACTIVE' &&
                        location?.status === 'ACTIVE' && (
                          <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                            Para desactivar la ubicación no debe tener
                            existencias asignadas.
                          </p>
                        )}
                    </div>
                    {status === 'INACTIVE' &&
                      location?.status === 'ACTIVE' && (
                        <div>
                          <FieldLabel htmlFor="location-status-reason">
                            Motivo de desactivación
                          </FieldLabel>
                          <Textarea
                            id="location-status-reason"
                            value={statusReason}
                            onChange={(event) =>
                              setStatusReason(event.target.value)
                            }
                            rows={2}
                            placeholder="Opcional: describe el motivo del cambio de estado..."
                            className="text-sm"
                            maxLength={300}
                          />
                        </div>
                      )}
                  </>
                )}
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
            </>
          )}

          <p className="flex items-start gap-2.5 rounded-lg border border-gray-200 bg-gray-50/70 px-4 py-3 text-sm text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
            {mode === 'edit'
              ? 'Los cambios actualizan únicamente la información de la ubicación. Las existencias no se modifican desde este formulario.'
              : isMultiLevelRackCreate
                ? 'Se crearán todas las ubicaciones del rack en estado Activa y sin existencias. Podrás asignar inventario mediante los movimientos correspondientes.'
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
                : isMultiLevelRackCreate
                  ? `Crear rack (${newRackSlots.length} ${
                      newRackSlots.length === 1 ? 'ubicación' : 'ubicaciones'
                    })`
                  : 'Crear ubicación'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
