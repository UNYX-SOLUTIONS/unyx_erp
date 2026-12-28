// frontend/src/features/logistics/data/control-center.mock.ts

import type {
  Dispatch,
  DispatchActivity,
  DispatchStatus,
  LogisticsRoute,
  LogisticsWarehouseOption,
} from '../types/logistics.types';

export const LOGISTICS_DATE = '2026-12-28';

export const LOGISTICS_WAREHOUSES: LogisticsWarehouseOption[] = [
  { code: 'GYE', city: 'Guayaquil' },
];

export interface LogisticsTeam {
  id: string;
  driverName: string;
  vehicleName: string;
}

export const LOGISTICS_TEAMS: LogisticsTeam[] = [
  { id: 'team-carlos', driverName: 'Carlos Vera', vehicleName: 'Camión 01' },
  { id: 'team-luis', driverName: 'Luis Torres', vehicleName: 'Camión 02' },
  { id: 'team-pedro', driverName: 'Pedro Mora', vehicleName: 'Camión 03' },
];

const DOCUMENTS = [
  { id: 'guide', label: 'Guía de remisión' },
  { id: 'order', label: 'Ver pedido' },
  { id: 'op', label: 'Ver orden OP' },
];

function buildActivity(
  code: string,
  status: DispatchStatus,
  _delayMinutes: number | null
): DispatchActivity[] {
  const events: DispatchActivity[] = [
    {
      id: `${code}-created`,
      title: 'Despacho creado',
      description: `Se generó el despacho ${code}.`,
      at: '27 dic 2026 · 18:20',
      tone: 'neutral',
    },
  ];

  if (status !== 'TO_SCHEDULE') {
    events.push({
      id: `${code}-scheduled`,
      title: 'Programación confirmada',
      description: 'Se asignó una ventana horaria y un equipo de entrega.',
      at: '28 dic 2026 · 08:10',
      tone: 'info',
    });

    if (status === 'SCHEDULED') {
      events.push({
        id: `${code}-prepared`,
        title: 'Preparación completada',
        description: 'La mercadería está lista para despacho en bodega.',
        at: '28 dic 2026 · 09:15',
        tone: 'info',
      });
    }

    if (status === 'TO_PICK') {
      events.push(
        {
          id: `${code}-prepared`,
          title: 'Preparación completada',
          description: 'La verificación de productos fue completada.',
          at: '28 dic 2026 · 09:15',
          tone: 'info',
        },
        {
          id: `${code}-ready`,
          title: 'Listo para retiro',
          description: 'La orden está lista para entrega al transportista.',
          at: '28 dic 2026 · 09:30',
          tone: 'info',
        }
      );
    }

    if (
      status === 'IN_ROUTE' ||
      status === 'DELIVERED' ||
      status === 'INCIDENT'
    ) {
      events.push(
        {
          id: `${code}-pickup`,
          title: 'Retiro de bodega confirmado',
          description: 'La mercadería fue recibida por el transportista.',
          at: '28 dic 2026 · 09:40',
          tone: 'info',
        }
      );
    }

    if (status === 'IN_ROUTE' || status === 'DELIVERED') {
      events.push({
        id: `${code}-in-route`,
        title: 'Entrega en ruta',
        description: 'El equipo inició el recorrido hacia el destino.',
        at: '28 dic 2026 · 10:05',
        tone: 'info',
      });
    }

    if (status === 'DELIVERED') {
      events.push({
        id: `${code}-delivered`,
        title: 'Entrega completada',
        description: 'El cliente recibió el pedido en el domicilio.',
        at: '28 dic 2026 · 09:05',
        tone: 'success',
      });
    }

    if (status === 'INCIDENT') {
      events.push({
        id: `${code}-incident`,
        title: 'Incidencia reportada',
        description: 'El equipo reportó una incidencia durante la entrega.',
        at: '28 dic 2026 · 10:55',
        tone: 'warning',
      });
    }
  }

  return events.reverse();
}

function startTimeOf(timeWindow: string | null): string {
  if (!timeWindow) return '09:00';
  const [start] = timeWindow.split('-');
  return start?.trim() || '09:00';
}

function addMinutes(time: string, minutes: number): string {
  const [hours, mins] = time.split(':').map((value) => Number(value));
  if (!Number.isFinite(hours) || !Number.isFinite(mins)) {
    return time;
  }
  const total = (hours * 60 + mins + minutes + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(
    total % 60
  ).padStart(2, '0')}`;
}

function formatNumericDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

type DispatchSeed = Omit<Dispatch, 'products' | 'documents' | 'activity'> & {
  products?: Dispatch['products'];
  documents?: Dispatch['documents'];
  activity?: Dispatch['activity'];
};

function createDispatch(seed: DispatchSeed): Dispatch {
  const deliveredAt = addMinutes(startTimeOf(seed.timeWindow), 5);
  const incidentTime = addMinutes(startTimeOf(seed.timeWindow), 25);
  return {
    ...seed,
    products: seed.products ?? [
      {
        id: `${seed.code}-prod-1`,
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: seed.units,
      },
    ],
    documents: seed.documents ?? DOCUMENTS,
    activity:
      seed.activity ?? buildActivity(seed.code, seed.status, seed.delayMinutes),
    deliveryConfirmation:
      seed.deliveryConfirmation ??
      (seed.status === 'DELIVERED'
        ? {
            deliveredAt,
            deliveredUnits: seed.units,
            receivedBy: seed.clientName,
            deliveredBy: seed.teamName ?? 'Sin asignar',
            evidence: {
              photoCount: 2,
              signer: seed.clientName,
              signedAt: deliveredAt,
            },
          }
        : null),
    incidentInfo:
      seed.incidentInfo ??
      (seed.status === 'INCIDENT'
        ? {
            type: 'Cliente no disponible',
            date: formatNumericDate(seed.date),
            time: incidentTime,
            reportedBy: seed.teamName ?? 'Sin asignar',
            observation:
              'No fue posible contactar al cliente al llegar al destino.',
            deliveredUnits: 0,
            affectedUnits: seed.units,
            custodyUnits: seed.units,
            resolutionStatus: 'PENDING',
            evidence: [
              { id: `${seed.code}-ev-1`, label: 'Puerta cerrada', time: incidentTime },
            ],
          }
        : null),
  };
}

export const MOCK_DISPATCHES: Dispatch[] = [
  createDispatch({
    id: 'OD-1048-01',
    code: 'OD-1048-01',
    orderNumber: 'PED-1048',
    orderCode: 'OP-1048-01',
    clientName: 'María López',
    phone: '+593 98 *** 1204',
    zone: 'Urdesa',
    deliveryCity: 'Guayaquil, Guayas',
    addressLine: 'Av. Víctor Emilio Estrada, Mz 4 Villa 12',
    addressReference: 'Entregar en recepción del edificio',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: '09:00',
    estimatedArrival: null,
    delayMinutes: null,
    units: 24,
    status: 'DELIVERED',
    teamId: 'team-carlos',
    teamName: 'Carlos Vera',
    vehicleName: 'Camión 01',
    routeId: 'RT-0028-01',
    products: [
      {
        id: 'OD-1048-01-prod-1',
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 14,
      },
      {
        id: 'OD-1048-01-prod-2',
        name: 'ADRIANA BEIGE',
        sku: 'WR305-B',
        quantity: 10,
      },
    ],
    mapPosition: { x: 50, y: 40 },
    coordinates: [-79.921, -2.164],
    routeStop: 1,
  }),
  createDispatch({
    id: 'OD-1054-01',
    code: 'OD-1054-01',
    orderNumber: 'PED-1054',
    orderCode: 'OP-1054-01',
    clientName: 'Darvid Thorrez',
    phone: '+593 99 *** 4821',
    zone: 'Samborondón',
    deliveryCity: 'Samborondón, Guayas',
    addressLine: 'Urb. Ciudad Celeste, Etapa La Brisa, Mz 12 V 4',
    addressReference: 'Entregar en garita principal',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: '10:00-10:30',
    estimatedArrival: '11:05',
    delayMinutes: 15,
    units: 10,
    status: 'IN_ROUTE',
    teamId: 'team-carlos',
    teamName: 'Carlos Vera',
    vehicleName: 'Camión 01',
    routeId: 'RT-0028-01',
    products: [
      {
        id: 'OD-1054-01-prod-1',
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 6,
      },
      {
        id: 'OD-1054-01-prod-2',
        name: 'ADAHIA NEGRO',
        sku: 'WR211-BLACK',
        quantity: 4,
      },
    ],
    activity: [
      {
        id: 'OD-1054-01-departed',
        title: 'Entrega en ruta',
        description: 'El conductor inició el recorrido hacia Samborondón.',
        at: '28 dic 2026 · 10:05',
        tone: 'info',
      },
      {
        id: 'OD-1054-01-warehouse',
        title: 'Salida de bodega',
        description: 'El pedido salió de Bodega GYE.',
        at: '28 dic 2026 · 09:52',
        tone: 'info',
      },
      {
        id: 'OD-1054-01-scheduled',
        title: 'Programación confirmada',
        description: 'Ventana prevista 10:00-10:30.',
        at: '28 dic 2026 · 09:10',
        tone: 'neutral',
      },
      {
        id: 'OD-1054-01-created',
        title: 'Despacho creado',
        description: 'Se generó el despacho OD-1054-01.',
        at: '27 dic 2026 · 18:20',
        tone: 'neutral',
      },
    ],
    mapPosition: { x: 89, y: 24 },
    coordinates: [-79.845, -2.118],
    routeStop: 2,
  }),
  createDispatch({
    id: 'OD-1042-01',
    code: 'OD-1042-01',
    orderNumber: 'PED-1042',
    orderCode: 'OP-1042-01',
    clientName: 'Andrés Pérez',
    phone: '+593 97 *** 6630',
    zone: 'Urdesa',
    deliveryCity: 'Guayaquil, Guayas',
    addressLine: 'Av. Las Aguas, Mz 8 Villa 3',
    addressReference: 'Casa de rejas blancas',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: '10:30-11:00',
    estimatedArrival: null,
    delayMinutes: null,
    units: 6,
    status: 'INCIDENT',
    teamId: 'team-pedro',
    teamName: 'Pedro Mora',
    vehicleName: 'Camión 03',
    routeId: null,
    mapPosition: { x: 72, y: 61 },
    coordinates: [-79.903, -2.181],
  }),
  createDispatch({
    id: 'OD-1060-01',
    code: 'OD-1060-01',
    orderNumber: 'PED-1060',
    orderCode: 'OP-1060-01',
    clientName: 'Sofía Castro',
    phone: '+593 99 *** 7741',
    zone: 'Los Ceibos',
    deliveryCity: 'Guayaquil, Guayas',
    addressLine: 'Av. del Bombero, Mz 15 Villa 7',
    addressReference: 'Entregar en vigilancia',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: '11:30',
    estimatedArrival: null,
    delayMinutes: null,
    units: 8,
    status: 'IN_ROUTE',
    teamId: 'team-luis',
    teamName: 'Luis Torres',
    vehicleName: 'Camión 02',
    routeId: 'RT-0028-02',
    mapPosition: { x: 50, y: 49 },
    coordinates: [-79.958, -2.161],
    mapLabel: '1',
    routeStop: 1,
  }),
  createDispatch({
    id: 'OD-1058-01',
    code: 'OD-1058-01',
    orderNumber: 'PED-1058',
    orderCode: 'OP-1058-01',
    clientName: 'Pedro García',
    phone: '+593 96 *** 2280',
    zone: 'Vía a la Costa',
    deliveryCity: 'Guayaquil, Guayas',
    addressLine: 'Km 14 Vía a la Costa, Urb. Parque del Sol',
    addressReference: 'Portón principal',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: '12:00',
    estimatedArrival: null,
    delayMinutes: null,
    units: 15,
    status: 'TO_PICK',
    teamId: 'team-luis',
    teamName: 'Luis Torres',
    vehicleName: 'Camión 02',
    routeId: 'RT-0028-02',
    mapPosition: { x: 39, y: 56 },
    coordinates: [-79.992, -2.19],
    routeStop: 2,
  }),
  createDispatch({
    id: 'OD-1054-02',
    code: 'OD-1054-02',
    orderNumber: 'PED-1054',
    orderCode: 'OP-1054-02',
    clientName: 'Darvid Thorrez',
    phone: '+593 99 *** 4821',
    zone: 'Samborondón',
    deliveryCity: 'Samborondón, Guayas',
    addressLine: 'Urb. Ciudad Celeste, Etapa La Brisa, Mz 12 V 4',
    addressReference: 'Entregar en garita principal',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: '14:00',
    estimatedArrival: null,
    delayMinutes: null,
    units: 20,
    status: 'SCHEDULED',
    teamId: 'team-carlos',
    teamName: 'Carlos Vera',
    vehicleName: 'Camión 01',
    routeId: 'RT-0028-01',
    mapPosition: { x: 94, y: 42 },
    coordinates: [-79.852, -2.134],
    mapLabel: '2',
    routeStop: 3,
  }),
  createDispatch({
    id: 'OP-1062-01',
    code: 'OP-1062-01',
    orderNumber: 'PED-1062',
    orderCode: 'OP-1062-01',
    clientName: 'Gabriela Molina',
    phone: '+593 98 *** 5519',
    zone: 'Urdesa',
    deliveryCity: 'Guayaquil, Guayas',
    addressLine: 'Av. Víctor Emilio Estrada 412 y Las Monjas',
    addressReference: 'Entregar en recepción',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: null,
    estimatedArrival: null,
    delayMinutes: null,
    units: 18,
    status: 'TO_SCHEDULE',
    teamId: null,
    teamName: null,
    vehicleName: null,
    routeId: null,
    products: [
      {
        id: 'OP-1062-01-prod-1',
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 12,
      },
      {
        id: 'OP-1062-01-prod-2',
        name: 'ADAHIA NEGRO',
        sku: 'WR211-BLACK',
        quantity: 6,
      },
    ],
    mapPosition: { x: 56, y: 67 },
    coordinates: [-79.914, -2.192],
  }),
  createDispatch({
    id: 'OP-1063-01',
    code: 'OP-1063-01',
    orderNumber: 'PED-1063',
    orderCode: 'OP-1063-01',
    clientName: 'Roberto Sánchez',
    phone: '+593 99 *** 3387',
    zone: 'Los Ceibos',
    deliveryCity: 'Guayaquil, Guayas',
    addressLine: 'Calle 2da, Mz 11 Villa 6',
    addressReference: 'Casa esquinera',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    warehouseCity: 'Guayaquil',
    timeWindow: null,
    estimatedArrival: null,
    delayMinutes: null,
    units: 6,
    status: 'TO_SCHEDULE',
    teamId: null,
    teamName: null,
    vehicleName: null,
    routeId: null,
    mapPosition: { x: 37, y: 63 },
    coordinates: [-79.972, -2.188],
  }),
];

export const MOCK_ROUTES: LogisticsRoute[] = [
  {
    id: 'RT-0028-01',
    code: 'RT-0028-01',
    name: 'Ruta Norte',
    status: 'IN_ROUTE',
    driverName: 'Carlos Vera',
    vehicleName: 'Camión 01',
    teamId: 'team-carlos',
    startTime: '08:30',
    completedStops: 1,
    totalStops: 3,
    nextClient: 'Darvid Thorrez',
    nextZone: 'Samborondón',
    estimatedArrival: '11:05',
    estimatedDelayMinutes: 35,
    locationUpdatedAgo: 'hace 25 segundos',
    locationOutdatedAgo: null,
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    mapPath: 'M 50 84 L 49 71 L 51 52 L 66 48 L 84 43 L 94 38',
    labelPosition: { x: 74, y: 33 },
    pathCoordinates: [
      [-79.93, -2.225],
      [-79.925, -2.202],
      [-79.921, -2.164],
      [-79.888, -2.145],
      [-79.852, -2.134],
      [-79.845, -2.118],
    ],
    labelCoordinates: [-79.888, -2.142],
  },
  {
    id: 'RT-0028-02',
    code: 'RT-0028-02',
    name: 'Ruta Oeste',
    status: 'IN_ROUTE',
    driverName: 'Luis Torres',
    vehicleName: 'Camión 02',
    teamId: 'team-luis',
    startTime: '10:00',
    completedStops: 0,
    totalStops: 2,
    nextClient: 'Sofía Castro',
    nextZone: 'Los Ceibos',
    estimatedArrival: null,
    estimatedDelayMinutes: null,
    locationUpdatedAgo: null,
    locationOutdatedAgo: 'hace 17 minutos',
    date: LOGISTICS_DATE,
    warehouseCode: 'GYE',
    mapPath: 'M 50 84 L 47 72 L 28 54 L 12 36',
    labelPosition: { x: 46, y: 74 },
    pathCoordinates: [
      [-79.93, -2.225],
      [-79.955, -2.205],
      [-79.958, -2.161],
      [-79.992, -2.19],
    ],
    labelCoordinates: [-79.968, -2.2],
  },
  {
    id: 'RT-0029-01',
    code: 'RT-0029-01',
    name: 'Ruta Norte',
    status: 'PENDING',
    driverName: 'Carlos Vera',
    vehicleName: 'Camión 01',
    teamId: 'team-carlos',
    startTime: '09:00',
    completedStops: 0,
    totalStops: 2,
    nextClient: 'Cliente por confirmar',
    nextZone: 'Guayaquil',
    estimatedArrival: null,
    estimatedDelayMinutes: null,
    locationUpdatedAgo: null,
    locationOutdatedAgo: null,
    date: '2026-12-29',
    warehouseCode: 'GYE',
    mapPath: 'M 50 84 L 49 71 L 51 52 L 66 48 L 84 43 L 94 38',
    labelPosition: { x: 74, y: 33 },
    pathCoordinates: [
      [-79.93, -2.225],
      [-79.925, -2.202],
      [-79.921, -2.164],
      [-79.888, -2.145],
      [-79.852, -2.134],
      [-79.845, -2.118],
    ],
    labelCoordinates: [-79.888, -2.142],
  },
  {
    id: 'RT-0029-02',
    code: 'RT-0029-02',
    name: 'Ruta Oeste',
    status: 'PENDING',
    driverName: 'Luis Torres',
    vehicleName: 'Camión 02',
    teamId: 'team-luis',
    startTime: '09:30',
    completedStops: 0,
    totalStops: 1,
    nextClient: 'Cliente por confirmar',
    nextZone: 'Guayaquil',
    estimatedArrival: null,
    estimatedDelayMinutes: null,
    locationUpdatedAgo: null,
    locationOutdatedAgo: null,
    date: '2026-12-29',
    warehouseCode: 'GYE',
    mapPath: 'M 50 84 L 47 72 L 28 54 L 12 36',
    labelPosition: { x: 46, y: 74 },
    pathCoordinates: [
      [-79.93, -2.225],
      [-79.955, -2.205],
      [-79.958, -2.161],
      [-79.992, -2.19],
    ],
    labelCoordinates: [-79.968, -2.2],
  },
];
