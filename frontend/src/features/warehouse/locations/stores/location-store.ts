// frontend/src/features/warehouse/locations/stores/location-store.ts

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  LocationActivityEntry,
  LocationDeactivationInfo,
  LocationProductLine,
  LocationType,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';

interface LocationStoreState {
  locations: WarehouseLocationItem[];
  addLocation: (input: {
    warehouseCode: string;
    warehouseCity: string;
    type: LocationType;
    zone: string;
    rack: string;
    level: string;
    code: string;
    name: string;
    observations: string;
  }) => WarehouseLocationItem;
  updateLocation: (
    id: string,
    input: {
      warehouseCode: string;
      warehouseCity: string;
      type: LocationType;
      zone: string;
      rack: string;
      level: string;
      code: string;
      name: string;
      observations: string;
    }
  ) => void;
  deactivateLocation: (id: string, reason: string) => void;
  reactivateLocation: (id: string, reason: string) => void;
}

const CURRENT_USER = 'Xavier Naranjo';

const DEFAULT_DEACTIVATION: LocationDeactivationInfo = {
  deactivatedBy: 'Xavier Naranjo',
  deactivatedAt: '2026-12-12T10:30:00',
  reason: 'Ubicación fuera de uso por reorganización de la bodega.',
};

const WAREHOUSES = [
  { code: 'GYE', city: 'Guayaquil' },
  { code: 'UIO', city: 'Quito' },
  { code: 'CUE', city: 'Cuenca' },
];

const ZONE_CONFIG: Array<{ zone: string; type: LocationType }> = [
  { zone: 'Zona A', type: 'RACK' },
  { zone: 'Zona B', type: 'RACK' },
  { zone: 'Zona C', type: 'FLOOR' },
  { zone: 'Despacho', type: 'DISPATCH' },
  { zone: 'Especial', type: 'UNAVAILABLE' },
];

const INITIAL_COUNTERS: Record<string, Record<string, number>> = {
  GYE: { A: 2, B: 2, C: 2, DES: 2, ND: 2 },
  UIO: { A: 2, B: 3, C: 2, DES: 2, ND: 2 },
  CUE: { A: 4, B: 4, C: 4, DES: 4, ND: 4 },
};

const ZONE_CODE_PREFIX: Record<string, string> = {
  'Zona A': 'A',
  'Zona B': 'B',
  'Zona C': 'C',
  Despacho: 'DES',
  Especial: 'ND',
};

const PRODUCT_POOL = [
  { name: 'ADAHIA GRIS', sku: 'WR211-G' },
  { name: 'ADAHIA NEGRO', sku: 'WR211-BLACK' },
  { name: 'ADAHIA BEIGE', sku: 'WR211B' },
  { name: 'ADRIANA BEIGE', sku: 'WR305-B' },
  { name: 'ALESSIA GRIS', sku: 'WR418-G' },
  { name: 'ALMA BEIGE', sku: 'WR528-B' },
  { name: 'ADAHIA BLANCO', sku: 'WR211-W' },
  { name: 'ALESSIA NEGRO', sku: 'WR418-N' },
  { name: 'MILAN NEGRA', sku: 'MIL-001-N' },
  { name: 'MILAN BLANCA', sku: 'MIL-001-B' },
  { name: 'ALESSIA BEIGE', sku: 'WR418-B' },
  { name: 'ALMA GRIS', sku: 'WR529-G' },
  { name: 'ADRIANA GRIS', sku: 'WR305-G' },
  { name: 'ADAHIA AZUL', sku: 'WR211-A' },
];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function buildLocationCode(
  zone: string,
  counter: number
): { code: string; rack: string; level: string } {
  if (zone === 'Zona A') {
    return {
      code: `A${pad2(counter)}-R01-N01`,
      rack: '01',
      level: '01',
    };
  }
  if (zone === 'Zona B') {
    return {
      code: `B${pad2(counter)}-R01-N01`,
      rack: '01',
      level: '01',
    };
  }
  if (zone === 'Zona C') {
    return {
      code: `C${pad2(counter)}-P01`,
      rack: '',
      level: '01',
    };
  }
  if (zone === 'Despacho') {
    return {
      code: `DES-${pad2(counter)}`,
      rack: '',
      level: pad2(counter),
    };
  }
  return {
    code: `ND-${pad2(counter)}`,
    rack: '',
    level: pad2(counter),
  };
}

function buildLocationName(
  zone: string,
  type: LocationType,
  code: string
): string {
  if (type === 'RACK') {
    return `Pasillo ${code.split('-')[0]} · Rack 01 · Nivel 01`;
  }
  if (type === 'FLOOR') {
    return `Almacenamiento en piso ${code}`;
  }
  if (type === 'DISPATCH') {
    return `Zona de despacho ${code}`;
  }
  return `Zona de productos no disponibles ${code}`;
}

function buildProducts(
  locationCode: string,
  storedVariants: number,
  physicalUnits: number,
  offset: number
): LocationProductLine[] {
  if (storedVariants <= 0) {
    return [];
  }
  const count = Math.min(storedVariants, PRODUCT_POOL.length);
  const physicals = Array.from({ length: count }, () => 0);
  if (physicalUnits > 0) {
    const base = Math.floor(physicalUnits / count);
    const remainder = physicalUnits % count;
    for (let index = 0; index < count; index += 1) {
      physicals[index] = base + (index < remainder ? 1 : 0);
    }
  }
  return physicals.map((physical, index) => {
    const product = PRODUCT_POOL[(offset + index) % PRODUCT_POOL.length];
    const reserved =
      physical > 0 ? Math.min(physical, Math.floor(physical * 0.16)) : 0;
    const unavailable =
      physical > 0 && index % 3 === 0
        ? Math.min(physical - reserved, 2)
        : 0;
    const available = Math.max(0, physical - reserved - unavailable);
    return {
      id: `${locationCode}-prod-${index + 1}`,
      name: product.name,
      sku: product.sku,
      physical,
      reserved,
      unavailable,
      available,
    };
  });
}

const A01_PRODUCTS: LocationProductLine[] = [
  { id: 'GYE-A01-R01-N01-prod-1', name: 'ADAHIA GRIS', sku: 'WR211-G', physical: 30, reserved: 5, unavailable: 0, available: 25 },
  { id: 'GYE-A01-R01-N01-prod-2', name: 'ADAHIA NEGRO', sku: 'WR211-BLACK', physical: 12, reserved: 2, unavailable: 0, available: 10 },
  { id: 'GYE-A01-R01-N01-prod-3', name: 'ADAHIA BEIGE', sku: 'WR211B', physical: 18, reserved: 3, unavailable: 2, available: 13 },
  { id: 'GYE-A01-R01-N01-prod-4', name: 'ADRIANA BEIGE', sku: 'WR305-B', physical: 16, reserved: 4, unavailable: 0, available: 12 },
  { id: 'GYE-A01-R01-N01-prod-5', name: 'ALESSIA GRIS', sku: 'WR418-G', physical: 14, reserved: 2, unavailable: 1, available: 11 },
  { id: 'GYE-A01-R01-N01-prod-6', name: 'ALMA BEIGE', sku: 'WR528-B', physical: 10, reserved: 0, unavailable: 0, available: 10 },
  { id: 'GYE-A01-R01-N01-prod-7', name: 'ADAHIA BLANCO', sku: 'WR211-W', physical: 8, reserved: 0, unavailable: 0, available: 8 },
  { id: 'GYE-A01-R01-N01-prod-8', name: 'ALESSIA NEGRO', sku: 'WR418-N', physical: 16, reserved: 4, unavailable: 2, available: 10 },
];

const A01_MOVEMENTS = [
  {
    id: 'GYE-A01-R01-N01-mov-0083',
    code: 'MOV-0083',
    date: '2026-12-11',
    productName: 'ADAHIA GRIS',
    sku: 'WR211-G',
    type: 'Reubicación recibida',
    quantity: 10,
    showSign: true,
    responsible: 'Carlos Vera',
  },
  {
    id: 'GYE-A01-R01-N01-mov-0082',
    code: 'MOV-0082',
    date: '2026-12-11',
    productName: 'ADAHIA BEIGE',
    sku: 'WR211B',
    type: 'Bloqueo de unidades',
    quantity: 2,
    showSign: false,
    responsible: 'Carlos Vera',
  },
  {
    id: 'GYE-A01-R01-N01-mov-0079',
    code: 'MOV-0079',
    date: '2026-12-10',
    productName: 'ADRIANA BEIGE',
    sku: 'WR305-B',
    type: 'Ingreso',
    quantity: 16,
    showSign: true,
    responsible: 'Carlos Vera',
  },
  {
    id: 'GYE-A01-R01-N01-mov-0076',
    code: 'MOV-0076',
    date: '2026-12-09',
    productName: 'ALESSIA GRIS',
    sku: 'WR418-G',
    type: 'Reubicación enviada',
    quantity: -4,
    showSign: true,
    responsible: 'Carlos Vera',
  },
  {
    id: 'GYE-A01-R01-N01-mov-0072',
    code: 'MOV-0072',
    date: '2026-12-08',
    productName: 'ADAHIA NEGRO',
    sku: 'WR211-BLACK',
    type: 'Ajuste positivo',
    quantity: 2,
    showSign: true,
    responsible: 'Xavier Naranjo',
  },
  {
    id: 'GYE-A01-R01-N01-mov-0068',
    code: 'MOV-0068',
    date: '2026-12-07',
    productName: 'ALESSIA NEGRO',
    sku: 'WR418-N',
    type: 'Reserva de pedido',
    quantity: 4,
    showSign: false,
    responsible: 'Carlos Vera',
  },
];

const A01_ACTIVITY: LocationActivityEntry[] = [
  {
    id: 'GYE-A01-R01-N01-act-created',
    kind: 'created',
    title: 'Ubicación creada',
    description:
      'Xavier Naranjo registró la ubicación A01-R01-N01 en la bodega Guayaquil — GYE.',
    actor: 'Xavier Naranjo',
    createdAt: '2026-12-01T09:00:00',
  },
  {
    id: 'GYE-A01-R01-N01-act-observations',
    kind: 'observations',
    title: 'Observaciones actualizadas',
    description:
      'Carlos Vera actualizó las observaciones de almacenamiento.',
    actor: 'Carlos Vera',
    createdAt: '2026-12-03T14:30:00',
  },
  {
    id: 'GYE-A01-R01-N01-act-updated',
    kind: 'updated',
    title: 'Información de ubicación actualizada',
    description:
      'Xavier Naranjo actualizó el nombre descriptivo de la ubicación.',
    actor: 'Xavier Naranjo',
    createdAt: '2026-12-05T10:15:00',
  },
];

function buildCreatedActivity(
  location: WarehouseLocationItem
): LocationActivityEntry {
  return {
    id: `${location.id}-act-created`,
    kind: 'created',
    title: 'Ubicación creada',
    description: `${CURRENT_USER} registró la ubicación ${location.code} en la bodega ${location.warehouseCity} — ${location.warehouseCode}.`,
    actor: CURRENT_USER,
    createdAt: '2026-12-01T09:00:00',
  };
}

function buildVisibleLocation(
  base: Omit<
    WarehouseLocationItem,
    | 'products'
    | 'movements'
    | 'activity'
    | 'observations'
    | 'deactivation'
  >,
  observations = ''
): WarehouseLocationItem {
  if (base.id === 'GYE-A01-R01-N01') {
    return {
      ...base,
      observations,
      deactivation: null,
      products: A01_PRODUCTS,
      movements: A01_MOVEMENTS,
      activity: A01_ACTIVITY,
    };
  }
  return {
    ...base,
    observations,
    deactivation: null,
    products: buildProducts(
      base.id,
      base.storedVariants,
      base.physicalUnits,
      2
    ),
    movements: [],
    activity: [],
  };
}

function createSeedLocations(): WarehouseLocationItem[] {
  const visible: WarehouseLocationItem[] = [
    buildVisibleLocation({
      id: 'GYE-A01-R01-N01',
      code: 'A01-R01-N01',
      name: 'Pasillo A01 · Rack 01 · Nivel 01',
      warehouseCode: 'GYE',
      warehouseCity: 'Guayaquil',
      zone: 'Zona A',
      type: 'RACK',
      rack: '01',
      level: '01',
      storedVariants: 8,
      physicalUnits: 124,
      status: 'ACTIVE',
    }),
    buildVisibleLocation({
      id: 'GYE-A01-R01-N02',
      code: 'A01-R01-N02',
      name: 'Pasillo A01 · Rack 01 · Nivel 02',
      warehouseCode: 'GYE',
      warehouseCity: 'Guayaquil',
      zone: 'Zona A',
      type: 'RACK',
      rack: '01',
      level: '02',
      storedVariants: 7,
      physicalUnits: 106,
      status: 'ACTIVE',
    }),
    buildVisibleLocation({
      id: 'GYE-A01-R02-N01',
      code: 'A01-R02-N01',
      name: 'Pasillo A01 · Rack 02 · Nivel 01',
      warehouseCode: 'GYE',
      warehouseCity: 'Guayaquil',
      zone: 'Zona A',
      type: 'RACK',
      rack: '02',
      level: '01',
      storedVariants: 10,
      physicalUnits: 185,
      status: 'ACTIVE',
    }),
    buildVisibleLocation({
      id: 'GYE-B01-R01-N01',
      code: 'B01-R01-N01',
      name: 'Pasillo B01 · Rack 01 · Nivel 01',
      warehouseCode: 'GYE',
      warehouseCity: 'Guayaquil',
      zone: 'Zona B',
      type: 'RACK',
      rack: '01',
      level: '01',
      storedVariants: 12,
      physicalUnits: 240,
      status: 'ACTIVE',
    }),
    buildVisibleLocation({
      id: 'GYE-C01-P01',
      code: 'C01-P01',
      name: 'Almacenamiento en piso C01-P01',
      warehouseCode: 'GYE',
      warehouseCity: 'Guayaquil',
      zone: 'Zona C',
      type: 'FLOOR',
      rack: '',
      level: '01',
      storedVariants: 5,
      physicalUnits: 38,
      status: 'ACTIVE',
    }),
    buildVisibleLocation({
      id: 'GYE-DES-01',
      code: 'DES-01',
      name: 'Zona de despacho DES-01',
      warehouseCode: 'GYE',
      warehouseCity: 'Guayaquil',
      zone: 'Despacho',
      type: 'DISPATCH',
      rack: '',
      level: '01',
      storedVariants: 3,
      physicalUnits: 24,
      status: 'ACTIVE',
    }),
    buildVisibleLocation({
      id: 'GYE-ND-01',
      code: 'ND-01',
      name: 'Zona de productos no disponibles ND-01',
      warehouseCode: 'GYE',
      warehouseCity: 'Guayaquil',
      zone: 'Especial',
      type: 'UNAVAILABLE',
      rack: '',
      level: '01',
      storedVariants: 4,
      physicalUnits: 9,
      status: 'ACTIVE',
    }),
    buildVisibleLocation({
      id: 'UIO-B01-R02-N02',
      code: 'B01-R02-N02',
      name: 'Pasillo B01 · Rack 02 · Nivel 02',
      warehouseCode: 'UIO',
      warehouseCity: 'Quito',
      zone: 'Zona B',
      type: 'RACK',
      rack: '02',
      level: '02',
      storedVariants: 8,
      physicalUnits: 0,
      status: 'INACTIVE',
    }),
  ];

  visible.forEach((location) => {
    if (location.activity.length === 0) {
      location.activity = [buildCreatedActivity(location)];
    }
  });

  const counters: Record<string, Record<string, number>> = {
    GYE: { ...INITIAL_COUNTERS.GYE },
    UIO: { ...INITIAL_COUNTERS.UIO },
    CUE: { ...INITIAL_COUNTERS.CUE },
  };
  const inactiveSlots = new Set([7, 22, 41]);
  let stockAssigned = 0;
  const generated: WarehouseLocationItem[] = [];

  for (let index = 0; index < 56; index += 1) {
    const warehouse = WAREHOUSES[index % WAREHOUSES.length];
    const zoneConfig = ZONE_CONFIG[index % ZONE_CONFIG.length];
    const prefix = ZONE_CODE_PREFIX[zoneConfig.zone];
    const counter = counters[warehouse.code][prefix];
    counters[warehouse.code][prefix] = counter + 1;
    const { code, rack, level } = buildLocationCode(
      zoneConfig.zone,
      counter
    );
    const inactive = inactiveSlots.has(index);
    const active = !inactive;

    let withStock = false;
    if (active && stockAssigned < 41) {
      withStock = true;
      stockAssigned += 1;
    }

    const storedVariants = withStock
      ? 3 + ((index * 5) % 12)
      : inactive
        ? 2 + (index % 5)
        : index % 3 === 0
          ? 2 + (index % 4)
          : 0;
    const physicalUnits = withStock ? 15 + ((index * 37) % 240) : 0;
    const id = `${warehouse.code}-${code}`;
    const location: WarehouseLocationItem = {
      id,
      code,
      name: buildLocationName(zoneConfig.zone, zoneConfig.type, code),
      warehouseCode: warehouse.code,
      warehouseCity: warehouse.city,
      zone: zoneConfig.zone,
      type: zoneConfig.type,
      rack,
      level,
      storedVariants,
      physicalUnits,
      status: inactive ? 'INACTIVE' : 'ACTIVE',
      observations: '',
      products: buildProducts(
        id,
        storedVariants,
        physicalUnits,
        index % PRODUCT_POOL.length
      ),
      movements: [],
      activity: [],
      deactivation: null,
    };
    location.activity = [buildCreatedActivity(location)];
    generated.push(location);
  }

  const all = [...visible, ...generated];
  for (const location of all) {
    if (location.status === 'INACTIVE' && !location.deactivation) {
      const deactivation = { ...DEFAULT_DEACTIVATION };
      location.deactivation = deactivation;
      location.activity = [
        ...location.activity,
        {
          id: `${location.id}-deactivated`,
          kind: 'deactivated',
          title: 'Ubicación desactivada',
          description: `${deactivation.deactivatedBy} desactivó la ubicación ${location.code}. Motivo: ${deactivation.reason}`,
          actor: deactivation.deactivatedBy,
          createdAt: deactivation.deactivatedAt,
        },
      ];
    }
  }
  return all;
}

export const useLocationStore = create<LocationStoreState>()(
  persist(
    (set, get) => ({
      locations: createSeedLocations(),
      addLocation: (input) => {
        const now = new Date().toISOString();
        let id = `${input.warehouseCode}-${input.code}`;
        if (get().locations.some((location) => location.id === id)) {
          id = `${id}-${Date.now()}`;
        }
        const location: WarehouseLocationItem = {
          id,
          code: input.code,
          name: input.name.trim(),
          warehouseCode: input.warehouseCode,
          warehouseCity: input.warehouseCity,
          zone: input.zone,
          type: input.type,
          rack: input.type === 'RACK' ? input.rack : '',
          level: input.level,
          storedVariants: 0,
          physicalUnits: 0,
          status: 'ACTIVE',
          observations: input.observations.trim(),
          products: [],
          movements: [],
          activity: [
            {
              id: `${id}-created-${Date.now()}`,
              kind: 'created',
              title: 'Ubicación creada',
              description: `${CURRENT_USER} registró la ubicación ${input.code} en la bodega ${input.warehouseCity} — ${input.warehouseCode}.`,
              actor: CURRENT_USER,
              createdAt: now,
            },
          ],
          deactivation: null,
        };
        set((state) => ({ locations: [location, ...state.locations] }));
        return location;
      },
      updateLocation: (id, input) =>
        set((state) => ({
          locations: state.locations.map((location) => {
            if (location.id !== id) {
              return location;
            }
            const now = new Date().toISOString();
            const infoChanged =
              location.warehouseCode !== input.warehouseCode ||
              location.warehouseCity !== input.warehouseCity ||
              location.type !== input.type ||
              location.zone !== input.zone ||
              location.rack !== (input.type === 'RACK' ? input.rack : '') ||
              location.level !== input.level ||
              location.code !== input.code ||
              location.name !== input.name.trim();
            const observationsChanged =
              location.observations !== input.observations.trim();
            const onlyNameChanged =
              infoChanged &&
              location.name !== input.name.trim() &&
              location.warehouseCode === input.warehouseCode &&
              location.type === input.type &&
              location.zone === input.zone &&
              location.rack === (input.type === 'RACK' ? input.rack : '') &&
              location.level === input.level &&
              location.code === input.code;

            const newActivity: LocationActivityEntry[] = [];
            if (infoChanged) {
              newActivity.push({
                id: `${id}-updated-${Date.now()}`,
                kind: 'updated',
                title: 'Información de ubicación actualizada',
                description: onlyNameChanged
                  ? `${CURRENT_USER} actualizó el nombre descriptivo de la ubicación.`
                  : `${CURRENT_USER} actualizó la información de la ubicación.`,
                actor: CURRENT_USER,
                createdAt: now,
              });
            }
            if (observationsChanged) {
              newActivity.push({
                id: `${id}-observations-${Date.now()}`,
                kind: 'observations',
                title: 'Observaciones actualizadas',
                description: `${CURRENT_USER} actualizó las observaciones de almacenamiento.`,
                actor: CURRENT_USER,
                createdAt: now,
              });
            }

            return {
              ...location,
              code: input.code,
              name: input.name.trim(),
              warehouseCode: input.warehouseCode,
              warehouseCity: input.warehouseCity,
              zone: input.zone,
              type: input.type,
              rack: input.type === 'RACK' ? input.rack : '',
              level: input.level,
              observations: input.observations.trim(),
              activity:
                newActivity.length > 0
                  ? [...location.activity, ...newActivity]
                  : location.activity,
            };
          }),
        })),
      deactivateLocation: (id, reason) =>
        set((state) => ({
          locations: state.locations.map((location) => {
            if (location.id !== id || location.status !== 'ACTIVE') {
              return location;
            }
            const now = new Date().toISOString();
            const trimmed = reason.trim();
            return {
              ...location,
              status: 'INACTIVE' as const,
              deactivation: {
                deactivatedBy: CURRENT_USER,
                deactivatedAt: now,
                reason: trimmed,
              },
              activity: [
                ...location.activity,
                {
                  id: `${id}-deactivated-${Date.now()}`,
                  kind: 'deactivated' as const,
                  title: 'Ubicación desactivada',
                  description: `${CURRENT_USER} desactivó la ubicación ${location.code}. Motivo: ${trimmed}.`,
                  actor: CURRENT_USER,
                  createdAt: now,
                },
              ],
            };
          }),
        })),
      reactivateLocation: (id, reason) =>
        set((state) => ({
          locations: state.locations.map((location) => {
            if (location.id !== id || location.status !== 'INACTIVE') {
              return location;
            }
            const now = new Date().toISOString();
            const trimmed = reason.trim();
            return {
              ...location,
              status: 'ACTIVE' as const,
              deactivation: null,
              activity: [
                ...location.activity,
                {
                  id: `${id}-reactivated-${Date.now()}`,
                  kind: 'reactivated' as const,
                  title: 'Ubicación reactivada',
                  description: `${CURRENT_USER} reactivó la ubicación ${location.code}. Motivo: ${trimmed}.`,
                  actor: CURRENT_USER,
                  createdAt: now,
                },
              ],
            };
          }),
        })),
    }),
    {
      name: 'unyx-warehouse-locations',
      version: 3,
      migrate: (persisted) => {
        const state = persisted as
          | { locations?: Array<Partial<WarehouseLocationItem>> }
          | undefined;
        const seed = createSeedLocations();
        const seedById = new Map(seed.map((location) => [location.id, location]));
        const raw = state?.locations ?? seed;
        const locations = raw.map((item) => {
          const matchedSeed = item.id ? seedById.get(item.id) : undefined;
          const base =
            item.products && item.activity
              ? (item as WarehouseLocationItem)
              : matchedSeed ?? (item as WarehouseLocationItem);
          const deactivation =
            item.deactivation ??
            (base.status === 'INACTIVE'
              ? { ...DEFAULT_DEACTIVATION }
              : null);
          return {
            ...base,
            ...item,
            products: base.products ?? [],
            movements: base.movements ?? [],
            activity: base.activity ?? [],
            deactivation,
          } as WarehouseLocationItem;
        });
        return { locations };
      },
      partialize: (state) => ({ locations: state.locations }),
    }
  )
);
