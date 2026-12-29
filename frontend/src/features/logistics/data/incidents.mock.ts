import type {
  Incident,
  IncidentActivity,
  IncidentAction,
  IncidentProduct,
  IncidentResolution,
  IncidentStatus,
  IncidentTeam,
  IncidentWarehouse,
} from '../types/incidents.types';
import {
  addMinutesToTime,
  formatNumericDate,
  formatShortDate,
} from '../utils/logistics-format';
import {
  addDaysToDate,
  buildResolutionObservation,
  INCIDENT_ACTION_LABEL,
} from '../utils/incidents';

type TeamKey = 'carlos' | 'luis' | 'pedro' | 'diego' | 'marco';

interface TeamInfo {
  team: IncidentTeam;
  warehouse: IncidentWarehouse;
  route: { code: string; name: string };
}

const TEAM_INFO: Record<TeamKey, TeamInfo> = {
  carlos: {
    team: { id: 'team-carlos', driverName: 'Carlos Vera', vehicleName: 'Camión 01' },
    warehouse: { code: 'GYE', city: 'Guayaquil' },
    route: { code: 'RT-0028-01', name: 'Ruta Norte' },
  },
  luis: {
    team: { id: 'team-luis', driverName: 'Luis Torres', vehicleName: 'Camión 02' },
    warehouse: { code: 'GYE', city: 'Guayaquil' },
    route: { code: 'RT-0028-02', name: 'Ruta Oeste' },
  },
  pedro: {
    team: { id: 'team-pedro', driverName: 'Pedro Mora', vehicleName: 'Camión 03' },
    warehouse: { code: 'GYE', city: 'Guayaquil' },
    route: { code: 'RT-0028-03', name: 'Ruta Sur' },
  },
  diego: {
    team: { id: 'team-diego', driverName: 'Diego Morales', vehicleName: 'Camión 04' },
    warehouse: { code: 'UIO', city: 'Quito' },
    route: { code: 'RT-0027-01', name: 'Ruta Norte' },
  },
  marco: {
    team: { id: 'team-marco', driverName: 'Marco Silva', vehicleName: 'Camión 06' },
    warehouse: { code: 'CUE', city: 'Cuenca' },
    route: { code: 'RT-0027-02', name: 'Ruta Centro' },
  },
};

interface ProductSeed {
  name?: string;
  sku?: string;
  quantity: number;
  affected?: number;
  affectedNote?: string;
}

interface ResolutionSeed {
  responsible?: string;
  definedAction?: string;
  observations?: string;
  actions?: IncidentAction[];
  resolvedAt?: string;
  resolvedTime?: string;
  resolvedBy?: string;
  resolutionObservations?: string;
}

interface IncidentSeed {
  code: string;
  dispatchCode: string;
  orderCode: string;
  preparationCode: string;
  clientName: string;
  phone?: string;
  zone: string;
  addressLine?: string;
  addressReference?: string;
  motive: string;
  origin?: string;
  description?: string;
  date: string;
  time: string;
  status: IncidentStatus;
  team: TeamKey;
  products: ProductSeed[];
  evidenceLabels?: string[];
  resolution?: ResolutionSeed;
}

function defaultDescription(motive: string): string {
  switch (motive) {
    case 'Producto dañado':
      return 'Durante la operación de entrega se identificó mercadería con daños en su estructura.';
    case 'Cliente no disponible':
      return 'No fue posible contactar al cliente al llegar al destino.';
    case 'Dirección incorrecta':
      return 'La dirección registrada no coincide con la ubicación real del cliente.';
    case 'Producto incorrecto':
      return 'El cliente reportó que recibió un producto diferente al solicitado.';
    case 'Faltante de mercadería':
      return 'Durante la recepción se identificó que faltaban unidades respecto al pedido.';
    default:
      return 'Se registró una novedad durante la operación de entrega.';
  }
}

function defaultOrigin(motive: string): string {
  return motive === 'Producto dañado' || motive === 'Faltante de mercadería'
    ? 'Durante el transporte'
    : 'Durante la entrega';
}

function defaultPhone(code: string): string {
  const numeric = Number(code.replace(/\D/g, '')) || 1;
  const prefix = numeric % 2 === 0 ? '99' : '98';
  const suffix = String(1000 + ((numeric * 137) % 9000)).padStart(4, '0');
  return `+593 ${prefix} *** ${suffix}`;
}

function buildProducts(
  code: string,
  seeds: ProductSeed[],
  motive: string
): IncidentProduct[] {
  return seeds.map((seed, index) => {
    const quantity = seed.quantity;
    const affected = Math.max(0, Math.min(quantity, seed.affected ?? 0));
    const unaffected = quantity - affected;
    return {
      id: `${code}-prod-${index + 1}`,
      name: seed.name ?? 'ADAHIA GRIS',
      sku: seed.sku ?? 'WR211-G',
      quantity,
      underCustody: quantity,
      unaffected,
      affected,
      affectedNote:
        affected > 0
          ? seed.affectedNote ??
            (motive === 'Producto dañado' ? 'Producto dañado' : motive)
          : null,
    };
  });
}

function buildResolvedActions(params: {
  code: string;
  date: string;
  time: string;
  team: IncidentTeam;
  warehouseCode: string;
  products: IncidentProduct[];
  motive: string;
}): IncidentAction[] {
  const { code, date, time, team, warehouseCode, products, motive } = params;
  const actions: IncidentAction[] = [];
  const sequence = code.split('-')[1] ?? '0000';
  const nextDate = addDaysToDate(date, 1);
  const allQuantities = products.map((product) => ({
    productId: product.id,
    quantity: product.quantity,
  }));
  const unaffectedTotal = products.reduce(
    (sum, product) => sum + product.unaffected,
    0
  );
  const affectedTotal = products.reduce(
    (sum, product) => sum + product.affected,
    0
  );
  const total = products.reduce((sum, product) => sum + product.quantity, 0);

  if (motive === 'Cliente no disponible' || motive === 'Dirección incorrecta') {
    actions.push({
      id: `${code}-action-reschedule`,
      type: 'RESCHEDULE',
      status: 'EXECUTED',
      quantities: allQuantities,
      observations: 'Reprogramación coordinada con el cliente.',
      newDate: nextDate,
      timeFrom: '10:00',
      timeTo: '11:00',
      teamId: team.id,
      teamName: team.driverName,
      vehicleName: team.vehicleName,
      routeMode: 'individual',
      routeCode: `RT-${sequence}-01`,
      routeName: `Ruta individual ${code}`,
      custodyOption: 'keep',
      executedAt: `${formatNumericDate(date)} — ${addMinutesToTime(time, 20)}`,
      executedBy: 'Xavier Naranjo',
    });
    actions.push({
      id: `${code}-action-continue`,
      type: 'CONTINUE_DELIVERY',
      status: 'EXECUTED',
      quantities: allQuantities,
      observations: 'Entrega completada en la nueva visita.',
      instructions: 'Continuar con la entrega según la nueva programación.',
      executedAt: `${formatNumericDate(nextDate)} — 10:12`,
      executedBy: team.driverName,
      totalDelivered: total,
      evidenceRegistered: true,
      signatureRegistered: true,
    });
    return actions;
  }

  if (unaffectedTotal > 0) {
    actions.push({
      id: `${code}-action-continue`,
      type: 'CONTINUE_DELIVERY',
      status: 'EXECUTED',
      quantities: products
        .filter((product) => product.unaffected > 0)
        .map((product) => ({
          productId: product.id,
          quantity: product.unaffected,
        })),
      observations: 'Entrega de mercadería en buen estado.',
      instructions:
        'Entregar las unidades en buen estado y mantener el resto bajo custodia.',
      executedAt: `${formatNumericDate(date)} — ${addMinutesToTime(time, 3)}`,
      executedBy: team.driverName,
      totalDelivered: unaffectedTotal,
      evidenceRegistered: true,
      signatureRegistered: true,
    });
  }

  if (affectedTotal > 0) {
    if (motive === 'Producto dañado') {
      actions.push({
        id: `${code}-action-return`,
        type: 'RETURN_TO_WAREHOUSE',
        status: 'EXECUTED',
        quantities: products
          .filter((product) => product.affected > 0)
          .map((product) => ({
            productId: product.id,
            quantity: product.affected,
          })),
        observations: 'Retorno de mercadería dañada para inspección.',
        orderCode: `OR-${sequence}-01`,
        destinationWarehouseCode: warehouseCode,
        expectedDate: date,
        expectedTimeFrom: '16:00',
        expectedTimeTo: '17:00',
        transportResponsible: `${team.driverName} — ${team.vehicleName}`,
        reason: 'Producto dañado durante el transporte',
        receivedAt: `${formatNumericDate(date)} — 16:25`,
        receivedCondition: 'Producto dañado',
        inventoryStatus: 'No disponible — pendiente de evaluación',
        executedAt: `${formatNumericDate(date)} — 16:25`,
        executedBy: 'Bodega',
      });
    }
    actions.push({
      id: `${code}-action-replacement`,
      type: 'REPLACEMENT',
      status: 'EXECUTED',
      quantities: products
        .filter((product) => product.affected > 0)
        .map((product) => ({
          productId: product.id,
          quantity: product.affected,
        })),
      observations: 'Reposición de las unidades afectadas.',
      orderCode: `REP-${sequence}-01`,
      warehouseCode,
      deliveredAt: `${formatNumericDate(nextDate)} — 10:30`,
      executedAt: `${formatNumericDate(nextDate)} — 10:30`,
      executedBy: team.driverName,
      replacementStage: 'DESPACHO',
      evidenceRegistered: true,
      signatureRegistered: true,
    });
  }

  return actions;
}

function numericToShortDate(value: string): string {
  const [day, month, year] = value.split('/');
  if (!day || !month || !year) {
    return value;
  }
  return formatShortDate(`${year}-${month}-${day}`);
}

function executedAtLabel(
  value: string | null | undefined,
  fallbackDate: string,
  fallbackTime: string
): string {
  if (!value) {
    return `${formatShortDate(fallbackDate)} · ${fallbackTime}`;
  }
  const [datePart, timePart] = value.split(' — ');
  if (!datePart || !timePart) {
    return value;
  }
  return `${numericToShortDate(datePart)} · ${timePart}`;
}

function buildActivity(
  incident: Incident,
  resolution: IncidentResolution
): IncidentActivity[] {
  const base: IncidentActivity[] = [
    {
      id: `${incident.code}-ev-incident`,
      title: 'Incidencia registrada',
      description: incident.description,
      at: `${formatShortDate(incident.date)} · ${incident.time}`,
      tone: 'warning',
    },
    {
      id: `${incident.code}-ev-route`,
      title: 'Entrega en ruta',
      description: 'El equipo de entrega inició el recorrido hacia el cliente.',
      at: `${formatShortDate(incident.date)} · ${addMinutesToTime(
        incident.time,
        -20
      )}`,
      tone: 'info',
    },
    {
      id: `${incident.code}-ev-created`,
      title: 'Despacho creado',
      description: `Se generó el despacho ${incident.dispatchCode}.`,
      at: `${formatShortDate(addDaysToDate(incident.date, -1))} · 18:20`,
      tone: 'neutral',
    },
  ];

  const actionEvents: IncidentActivity[] = [];
  const nextDate = addDaysToDate(incident.date, 1);
  for (const action of resolution.actions) {
    if (action.status !== 'EXECUTED') {
      continue;
    }
    if (action.type === 'RESCHEDULE') {
      actionEvents.push({
        id: `${action.id}-ev`,
        title: 'Entrega reprogramada',
        description: `Nueva fecha ${formatNumericDate(
          action.newDate ?? nextDate
        )} · ${action.timeFrom ?? '10:00'}–${action.timeTo ?? '11:00'}.`,
        at: executedAtLabel(
          action.executedAt,
          incident.date,
          addMinutesToTime(incident.time, 20)
        ),
        tone: 'info',
      });
    } else if (action.type === 'CONTINUE_DELIVERY') {
      actionEvents.push({
        id: `${action.id}-ev`,
        title: 'Entrega de mercadería registrada',
        description: `${
          action.totalDelivered ?? 0
        } unidades entregadas con evidencias y firma del receptor.`,
        at: executedAtLabel(
          action.executedAt,
          incident.date,
          addMinutesToTime(incident.time, 3)
        ),
        tone: 'success',
      });
    } else if (action.type === 'RETURN_TO_WAREHOUSE') {
      actionEvents.push({
        id: `${action.id}-ev`,
        title: 'Recepción de mercadería en bodega',
        description: `Orden ${action.orderCode ?? ''}: mercadería recibida en bodega.`,
        at: executedAtLabel(
          action.executedAt,
          incident.date,
          '16:25'
        ),
        tone: 'success',
      });
    } else if (action.type === 'REPLACEMENT') {
      actionEvents.push({
        id: `${action.id}-ev`,
        title: 'Reposición entregada',
        description: `Orden ${action.orderCode ?? ''}: entrega de reposición completada.`,
        at: executedAtLabel(
          action.executedAt,
          nextDate,
          '10:30'
        ),
        tone: 'success',
      });
    }
  }

  if (resolution.resolvedAt && resolution.resolvedTime) {
    actionEvents.push({
      id: `${incident.code}-ev-resolved`,
      title: 'Incidencia resuelta',
      description:
        'Todas las acciones de resolución fueron ejecutadas y la mercadería se encuentra regularizada.',
      at: `${numericToShortDate(resolution.resolvedAt)} · ${resolution.resolvedTime}`,
      tone: 'success',
    });
  }

  return [...actionEvents.reverse(), ...base];
}

function buildIncident(seed: IncidentSeed): Incident {
  const teamInfo = TEAM_INFO[seed.team];
  const products = buildProducts(seed.code, seed.products, seed.motive);
  const description = seed.description ?? defaultDescription(seed.motive);
  const resolution: IncidentResolution = {
    responsible: seed.resolution?.responsible ?? null,
    definedAction: seed.resolution?.definedAction ?? null,
    observations: seed.resolution?.observations ?? '',
    actions: seed.resolution?.actions ?? [],
    resolvedAt: seed.resolution?.resolvedAt ?? null,
    resolvedTime: seed.resolution?.resolvedTime ?? null,
    resolvedBy: seed.resolution?.resolvedBy ?? null,
    resolutionObservations: seed.resolution?.resolutionObservations ?? null,
  };

  const incident: Incident = {
    id: seed.code,
    code: seed.code,
    dispatchCode: seed.dispatchCode,
    orderCode: seed.orderCode,
    preparationCode: seed.preparationCode,
    motive: seed.motive,
    origin: seed.origin ?? defaultOrigin(seed.motive),
    description,
    reportedBy: teamInfo.team.driverName,
    date: seed.date,
    time: seed.time,
    status: seed.status,
    warehouse: teamInfo.warehouse,
    team: teamInfo.team,
    route: teamInfo.route,
    client: {
      name: seed.clientName,
      phone: seed.phone ?? defaultPhone(seed.code),
      zone: seed.zone,
      city: teamInfo.warehouse.city,
      addressLine: seed.addressLine ?? 'Dirección registrada en el pedido',
      addressReference: seed.addressReference ?? 'Entregar en recepción.',
    },
    products,
    evidence: (seed.evidenceLabels ?? ['Evidencia fotográfica']).map(
      (label, index) => ({
        id: `${seed.code}-evidence-${index + 1}`,
        label,
        time: addMinutesToTime(seed.time, index),
      })
    ),
    activity: [],
    custody: {
      responsible: teamInfo.team.driverName,
      vehicle: teamInfo.team.vehicleName,
      route: `${teamInfo.route.name} — ${teamInfo.route.code}`,
      originWarehouse: `${teamInfo.warehouse.city} — ${teamInfo.warehouse.code}`,
      currentCustody: 'Equipo de entrega',
    },
    resolution,
  };

  if (seed.status === 'RESOLVED') {
    if (incident.resolution.actions.length === 0) {
      incident.resolution.actions = buildResolvedActions({
        code: seed.code,
        date: seed.date,
        time: seed.time,
        team: teamInfo.team,
        warehouseCode: teamInfo.warehouse.code,
        products,
        motive: seed.motive,
      });
    }
    const resolvedDate = addDaysToDate(seed.date, 1);
    incident.resolution.responsible =
      incident.resolution.responsible ?? 'Xavier Naranjo';
    incident.resolution.definedAction =
      incident.resolution.definedAction ??
      incident.resolution.actions
        .map((action) => INCIDENT_ACTION_LABEL[action.type])
        .join(', ');
    incident.resolution.resolvedAt =
      incident.resolution.resolvedAt ?? formatNumericDate(resolvedDate);
    incident.resolution.resolvedTime =
      incident.resolution.resolvedTime ?? '10:35';
    incident.resolution.resolvedBy =
      incident.resolution.resolvedBy ?? incident.resolution.responsible;
    incident.resolution.resolutionObservations =
      incident.resolution.resolutionObservations ??
      buildResolutionObservation(incident);
  }

  incident.activity = buildActivity(incident, incident.resolution);
  return incident;
}

function filler(input: {
  code: string;
  order: number;
  clientName: string;
  zone: string;
  motive: string;
  date: string;
  time: string;
  status: IncidentStatus;
  team: TeamKey;
  total: number;
  affected: number;
  resolution?: ResolutionSeed;
}): IncidentSeed {
  return {
    code: input.code,
    dispatchCode: `OD-${input.order}-01`,
    orderCode: `PED-${input.order}`,
    preparationCode: `OP-${input.order}-01`,
    clientName: input.clientName,
    zone: input.zone,
    motive: input.motive,
    date: input.date,
    time: input.time,
    status: input.status,
    team: input.team,
    products: [{ quantity: input.total, affected: input.affected }],
    resolution: input.resolution,
  };
}

const DETAILED_SEEDS: IncidentSeed[] = [
  {
    code: 'INC-0028',
    dispatchCode: 'OD-1062-01',
    orderCode: 'PED-1062',
    preparationCode: 'OP-1062-01',
    clientName: 'Gabriela Molina',
    phone: '+593 99 *** 4821',
    zone: 'Urdesa',
    addressLine: 'Av. Víctor Emilio Estrada 412 y Las Monjas',
    addressReference: 'Entregar en recepción.',
    motive: 'Producto dañado',
    origin: 'Durante el transporte',
    description:
      'Durante el transporte se identificó una silla ADAHIA GRIS con daños en su estructura.',
    date: '2026-12-28',
    time: '12:45',
    status: 'PENDING',
    team: 'luis',
    products: [
      {
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 12,
        affected: 1,
        affectedNote: 'Producto dañado',
      },
      {
        name: 'ADAHIA NEGRO',
        sku: 'WR211-BLACK',
        quantity: 6,
        affected: 0,
      },
    ],
    evidenceLabels: ['Daño en estructura', 'Etiqueta del producto'],
  },
  {
    code: 'INC-0027',
    dispatchCode: 'OD-1042-01',
    orderCode: 'PED-1042',
    preparationCode: 'OP-1042-01',
    clientName: 'Andrés Pérez',
    phone: '+593 97 *** 6630',
    zone: 'Urdesa',
    addressLine: 'Av. Las Aguas, Mz 8 Villa 3',
    addressReference: 'Casa de rejas blancas',
    motive: 'Cliente no disponible',
    origin: 'Durante la entrega',
    description: 'No fue posible contactar al cliente al llegar al destino.',
    date: '2026-12-28',
    time: '10:48',
    status: 'IN_PROGRESS',
    team: 'pedro',
    products: [
      {
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 6,
        affected: 6,
        affectedNote: 'Cliente no disponible',
      },
    ],
    evidenceLabels: ['Puerta cerrada'],
    resolution: {
      responsible: 'Xavier Naranjo',
      observations: 'Contactar al cliente para coordinar una nueva visita.',
    },
  },
  {
    code: 'INC-0026',
    dispatchCode: 'OD-1038-01',
    orderCode: 'PED-1038',
    preparationCode: 'OP-1038-01',
    clientName: 'María López',
    phone: '+593 98 *** 1204',
    zone: 'Los Ceibos',
    addressLine: 'Av. del Bombero, Mz 15 Villa 7',
    addressReference: 'Entregar en vigilancia',
    motive: 'Dirección incorrecta',
    origin: 'Durante la entrega',
    description:
      'La dirección registrada no coincidía con la ubicación real del cliente.',
    date: '2026-12-27',
    time: '15:20',
    status: 'TO_EXECUTE',
    team: 'carlos',
    products: [
      {
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 14,
        affected: 14,
        affectedNote: 'Dirección incorrecta',
      },
      {
        name: 'ADRIANA BEIGE',
        sku: 'WR305-B',
        quantity: 10,
        affected: 10,
        affectedNote: 'Dirección incorrecta',
      },
    ],
    evidenceLabels: ['Fachada del domicilio'],
    resolution: {
      responsible: 'Xavier Naranjo',
      definedAction: 'Continuar entrega',
      observations:
        'Reintentar la entrega en la dirección verificada con el cliente.',
      actions: [
        {
          id: 'INC-0026-action-continue',
          type: 'CONTINUE_DELIVERY',
          status: 'PENDING',
          quantities: [
            { productId: 'INC-0026-prod-1', quantity: 14 },
            { productId: 'INC-0026-prod-2', quantity: 10 },
          ],
          observations: 'Coordinar nueva visita con el cliente.',
          instructions: 'Continuar con la entrega en la dirección verificada.',
          evidenceRegistered: false,
          signatureRegistered: false,
        },
      ],
    },
  },
  {
    code: 'INC-0025',
    dispatchCode: 'OD-1035-01',
    orderCode: 'PED-1035',
    preparationCode: 'OP-1035-01',
    clientName: 'Pedro García',
    phone: '+593 96 *** 2280',
    zone: 'Vía a la Costa',
    addressLine: 'Km 14 Vía a la Costa, Urb. Parque del Sol',
    addressReference: 'Portón principal',
    motive: 'Producto incorrecto',
    origin: 'Durante la entrega',
    description:
      'El cliente reportó que recibió un modelo diferente al solicitado en su pedido.',
    date: '2026-12-26',
    time: '11:15',
    status: 'RESOLVED',
    team: 'luis',
    products: [
      {
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 10,
        affected: 2,
        affectedNote: 'Producto incorrecto',
      },
      {
        name: 'ADAHIA NEGRO',
        sku: 'WR211-BLACK',
        quantity: 5,
        affected: 0,
      },
    ],
    evidenceLabels: ['Producto recibido', 'Etiqueta del producto'],
    resolution: {
      responsible: 'Xavier Naranjo',
      definedAction: 'Continuar entrega, Reposición de productos',
      observations:
        'Entregar las unidades correctas y reponer los productos incorrectos.',
      resolvedAt: '27/12/2026',
      resolvedTime: '09:40',
      resolvedBy: 'Xavier Naranjo',
      actions: [
        {
          id: 'INC-0025-action-continue',
          type: 'CONTINUE_DELIVERY',
          status: 'EXECUTED',
          quantities: [
            { productId: 'INC-0025-prod-1', quantity: 8 },
            { productId: 'INC-0025-prod-2', quantity: 5 },
          ],
          observations: 'Entrega de las unidades correctas.',
          instructions: 'Entregar las unidades en buen estado.',
          executedAt: '26/12/2026 — 11:18',
          executedBy: 'Luis Torres',
          totalDelivered: 13,
          evidenceRegistered: true,
          signatureRegistered: true,
        },
        {
          id: 'INC-0025-action-replacement',
          type: 'REPLACEMENT',
          status: 'EXECUTED',
          quantities: [{ productId: 'INC-0025-prod-1', quantity: 2 }],
          observations: 'Reposición de las unidades incorrectas.',
          orderCode: 'REP-0025-01',
          warehouseCode: 'GYE',
          deliveredAt: '27/12/2026 — 09:32',
          executedAt: '27/12/2026 — 09:32',
          executedBy: 'Luis Torres',
          replacementStage: 'DESPACHO',
          evidenceRegistered: true,
          signatureRegistered: true,
        },
      ],
    },
  },
  {
    code: 'INC-0024',
    dispatchCode: 'OD-1031-01',
    orderCode: 'PED-1031',
    preparationCode: 'OP-1031-01',
    clientName: 'Comercializadora Andina',
    phone: '+593 99 *** 1902',
    zone: 'Iñaquito',
    addressLine: 'Av. Naciones Unidas y Japón, Edif. Andino',
    addressReference: 'Entregar en recepción.',
    motive: 'Producto dañado',
    origin: 'Durante el transporte',
    description:
      'Durante el transporte se identificaron unidades con daños en su estructura.',
    date: '2026-12-26',
    time: '09:30',
    status: 'PENDING',
    team: 'diego',
    products: [
      {
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 12,
        affected: 3,
        affectedNote: 'Producto dañado',
      },
    ],
    evidenceLabels: ['Daño en estructura', 'Pallet afectado'],
  },
  {
    code: 'INC-0023',
    dispatchCode: 'OD-1029-01',
    orderCode: 'PED-1029',
    preparationCode: 'OP-1029-01',
    clientName: 'Hotel Plaza Sur',
    phone: '+593 98 *** 7710',
    zone: 'El Ejido',
    addressLine: 'Av. 6 de Diciembre y Whymper, Hotel Plaza Sur',
    addressReference: 'Entregar en recepción principal',
    motive: 'Cliente no disponible',
    origin: 'Durante la entrega',
    description:
      'No se pudo completar la entrega porque el responsable de recepción no se encontraba disponible.',
    date: '2026-12-25',
    time: '16:10',
    status: 'RESOLVED',
    team: 'marco',
    products: [
      {
        name: 'ADAHIA GRIS',
        sku: 'WR211-G',
        quantity: 10,
        affected: 10,
        affectedNote: 'Cliente no disponible',
      },
    ],
    evidenceLabels: ['Recepción cerrada'],
    resolution: {
      responsible: 'Xavier Naranjo',
      definedAction: 'Reprogramar entrega, Continuar entrega',
      resolvedAt: '26/12/2026',
      resolvedTime: '10:20',
      resolvedBy: 'Xavier Naranjo',
      actions: [
        {
          id: 'INC-0023-action-reschedule',
          type: 'RESCHEDULE',
          status: 'EXECUTED',
          quantities: [{ productId: 'INC-0023-prod-1', quantity: 10 }],
          observations: 'Entrega reprogramada con el hotel.',
          newDate: '2026-12-26',
          timeFrom: '10:00',
          timeTo: '11:00',
          teamId: 'team-marco',
          teamName: 'Marco Silva',
          vehicleName: 'Camión 06',
          routeMode: 'individual',
          routeCode: 'RT-0026-01',
          routeName: 'Ruta individual Hotel Plaza Sur',
          custodyOption: 'keep',
          executedAt: '25/12/2026 — 16:30',
          executedBy: 'Xavier Naranjo',
        },
        {
          id: 'INC-0023-action-continue',
          type: 'CONTINUE_DELIVERY',
          status: 'EXECUTED',
          quantities: [{ productId: 'INC-0023-prod-1', quantity: 10 }],
          observations: 'Entrega completada en la nueva visita.',
          instructions: 'Continuar con la entrega según la nueva programación.',
          executedAt: '26/12/2026 — 10:12',
          executedBy: 'Marco Silva',
          totalDelivered: 10,
          evidenceRegistered: true,
          signatureRegistered: true,
        },
      ],
    },
  },
];

const FILLER_SEEDS: IncidentSeed[] = [
  filler({ code: 'INC-0022', order: 1028, clientName: 'Distribuidora Pacífico', zone: 'Alborada', motive: 'Producto dañado', date: '2026-12-24', time: '14:30', status: 'PENDING', team: 'luis', total: 18, affected: 2 }),
  filler({ code: 'INC-0021', order: 1027, clientName: 'Ana Torres', zone: 'Samborondón', motive: 'Cliente no disponible', date: '2026-12-24', time: '10:15', status: 'IN_PROGRESS', team: 'carlos', total: 8, affected: 8, resolution: { responsible: 'Xavier Naranjo', observations: 'Coordinar reprogramación con el cliente.' } }),
  filler({ code: 'INC-0020', order: 1026, clientName: 'Comercial Ruiz', zone: 'Centro', motive: 'Producto incorrecto', date: '2026-12-23', time: '16:40', status: 'RESOLVED', team: 'pedro', total: 12, affected: 1 }),
  filler({ code: 'INC-0019', order: 1025, clientName: 'Muebles del Hogar', zone: 'La Carolina', motive: 'Producto dañado', date: '2026-12-23', time: '11:05', status: 'RESOLVED', team: 'diego', total: 20, affected: 3 }),
  filler({ code: 'INC-0018', order: 1024, clientName: 'Juan Carlos Vera', zone: 'Vía a la Costa', motive: 'Dirección incorrecta', date: '2026-12-22', time: '15:50', status: 'PENDING', team: 'luis', total: 6, affected: 6 }),
  filler({
    code: 'INC-0017',
    order: 1023,
    clientName: 'Ferretería Industrial S.A.',
    zone: 'Cumbayá',
    motive: 'Producto dañado',
    date: '2026-12-22',
    time: '09:25',
    status: 'TO_EXECUTE',
    team: 'diego',
    total: 15,
    affected: 2,
    resolution: {
      responsible: 'Xavier Naranjo',
      definedAction: 'Continuar entrega, Retornar a bodega, Reposición de productos',
      observations: 'Gestionar el retorno de las unidades dañadas y su reposición.',
      actions: [
        {
          id: 'INC-0017-action-continue',
          type: 'CONTINUE_DELIVERY',
          status: 'PENDING',
          quantities: [{ productId: 'INC-0017-prod-1', quantity: 13 }],
          observations: 'Entregar las unidades en buen estado.',
          instructions: 'Continuar con la entrega de las 13 unidades en buen estado.',
          evidenceRegistered: false,
          signatureRegistered: false,
        },
        {
          id: 'INC-0017-action-return',
          type: 'RETURN_TO_WAREHOUSE',
          status: 'PENDING',
          quantities: [{ productId: 'INC-0017-prod-1', quantity: 2 }],
          observations: 'Retornar las unidades dañadas a bodega.',
          orderCode: 'OR-0017-01',
          destinationWarehouseCode: 'UIO',
          expectedDate: '2026-12-22',
          expectedTimeFrom: '16:00',
          expectedTimeTo: '17:00',
          transportResponsible: 'Diego Morales — Camión 04',
          reason: 'Producto dañado durante el transporte',
          receivedAt: null,
          receivedCondition: null,
          inventoryStatus: null,
        },
        {
          id: 'INC-0017-action-replacement',
          type: 'REPLACEMENT',
          status: 'PENDING',
          quantities: [{ productId: 'INC-0017-prod-1', quantity: 2 }],
          observations: 'Reponer las unidades dañadas.',
          orderCode: 'REP-0017-01',
          warehouseCode: 'UIO',
          replacementStage: 'PREPARACION',
        },
      ],
    },
  }),
  filler({ code: 'INC-0016', order: 1022, clientName: 'Colegio San Gabriel', zone: 'El Batán', motive: 'Cliente no disponible', date: '2026-12-21', time: '13:10', status: 'RESOLVED', team: 'diego', total: 14, affected: 14 }),
  filler({ code: 'INC-0015', order: 1021, clientName: 'María Fernanda Ruiz', zone: 'Yanuncay', motive: 'Producto incorrecto', date: '2026-12-20', time: '17:05', status: 'PENDING', team: 'marco', total: 9, affected: 2 }),
  filler({ code: 'INC-0014', order: 1020, clientName: 'Distribuidora Andina', zone: 'Urdesa', motive: 'Faltante de mercadería', date: '2026-12-20', time: '10:20', status: 'RESOLVED', team: 'carlos', total: 16, affected: 2 }),
  filler({ code: 'INC-0013', order: 1019, clientName: 'Luis Mendoza', zone: 'Los Ceibos', motive: 'Producto dañado', date: '2026-12-19', time: '15:35', status: 'RESOLVED', team: 'luis', total: 10, affected: 1 }),
  filler({ code: 'INC-0012', order: 1018, clientName: 'Constructora Pacífico', zone: 'El Vergel', motive: 'Cliente no disponible', date: '2026-12-19', time: '09:45', status: 'RESOLVED', team: 'marco', total: 22, affected: 22 }),
  filler({ code: 'INC-0011', order: 1017, clientName: 'Farmacia Central', zone: 'Alborada', motive: 'Producto incorrecto', date: '2026-12-18', time: '16:25', status: 'RESOLVED', team: 'pedro', total: 8, affected: 1 }),
  filler({ code: 'INC-0010', order: 1016, clientName: 'Boutique Aurora', zone: 'Urdesa', motive: 'Producto dañado', date: '2026-12-18', time: '11:40', status: 'PENDING', team: 'carlos', total: 5, affected: 1 }),
  filler({ code: 'INC-0009', order: 1015, clientName: 'Supermercados del Sur', zone: 'Centro Histórico', motive: 'Dirección incorrecta', date: '2026-12-17', time: '14:15', status: 'IN_PROGRESS', team: 'marco', total: 26, affected: 26, resolution: { responsible: 'Xavier Naranjo', observations: 'Validar la dirección correcta antes de reprogramar.' } }),
  filler({ code: 'INC-0008', order: 1014, clientName: 'Patricia Salazar', zone: 'Samborondón', motive: 'Cliente no disponible', date: '2026-12-17', time: '08:55', status: 'RESOLVED', team: 'luis', total: 12, affected: 12 }),
  filler({ code: 'INC-0007', order: 1013, clientName: 'Importadora Central', zone: 'Iñaquito', motive: 'Faltante de mercadería', date: '2026-12-16', time: '16:00', status: 'RESOLVED', team: 'diego', total: 18, affected: 3 }),
  filler({ code: 'INC-0006', order: 1012, clientName: 'Carlos Andrade', zone: 'Los Ceibos', motive: 'Producto dañado', date: '2026-12-16', time: '10:30', status: 'RESOLVED', team: 'carlos', total: 7, affected: 1 }),
  filler({ code: 'INC-0005', order: 1011, clientName: 'Cafetería El Mirador', zone: 'El Ejido', motive: 'Producto incorrecto', date: '2026-12-15', time: '15:10', status: 'RESOLVED', team: 'marco', total: 6, affected: 1 }),
  filler({ code: 'INC-0004', order: 1010, clientName: 'Gloria Mendoza', zone: 'La Carolina', motive: 'Cliente no disponible', date: '2026-12-15', time: '09:50', status: 'PENDING', team: 'diego', total: 4, affected: 4 }),
  filler({ code: 'INC-0003', order: 1009, clientName: 'Distribuidora La Unión', zone: 'Vía a la Costa', motive: 'Producto dañado', date: '2026-12-14', time: '17:20', status: 'RESOLVED', team: 'pedro', total: 11, affected: 2 }),
  filler({ code: 'INC-0002', order: 1008, clientName: 'Jorge Zambrano', zone: 'Urdesa', motive: 'Dirección incorrecta', date: '2026-12-14', time: '12:05', status: 'RESOLVED', team: 'luis', total: 9, affected: 9 }),
  filler({ code: 'INC-0001', order: 1007, clientName: 'Clínica Santa María', zone: 'Yanuncay', motive: 'Faltante de mercadería', date: '2026-12-13', time: '16:45', status: 'RESOLVED', team: 'marco', total: 13, affected: 2 }),
  filler({ code: 'INC-0037', order: 1006, clientName: 'Mueblería Británica', zone: 'Alborada', motive: 'Producto dañado', date: '2026-12-12', time: '15:30', status: 'RESOLVED', team: 'carlos', total: 15, affected: 2 }),
  filler({ code: 'INC-0036', order: 1005, clientName: 'Papelería Nacional', zone: 'El Batán', motive: 'Producto incorrecto', date: '2026-12-12', time: '09:10', status: 'RESOLVED', team: 'diego', total: 10, affected: 1 }),
  filler({ code: 'INC-0035', order: 1004, clientName: 'Sofía Herrera', zone: 'Los Ceibos', motive: 'Cliente no disponible', date: '2026-12-11', time: '14:50', status: 'RESOLVED', team: 'luis', total: 5, affected: 5 }),
  filler({ code: 'INC-0034', order: 1003, clientName: 'Talleres del Norte', zone: 'Cumbayá', motive: 'Faltante de mercadería', date: '2026-12-11', time: '08:40', status: 'RESOLVED', team: 'diego', total: 17, affected: 4 }),
  filler({ code: 'INC-0033', order: 1002, clientName: 'Comercial Paredes', zone: 'El Vergel', motive: 'Producto dañado', date: '2026-12-10', time: '16:20', status: 'PENDING', team: 'marco', total: 8, affected: 1 }),
  filler({ code: 'INC-0032', order: 1001, clientName: 'Andrea Villacís', zone: 'Samborondón', motive: 'Dirección incorrecta', date: '2026-12-10', time: '10:05', status: 'RESOLVED', team: 'pedro', total: 7, affected: 7 }),
  filler({ code: 'INC-0031', order: 1000, clientName: 'Distribuidora El Sol', zone: 'Urdesa', motive: 'Producto dañado', date: '2026-12-09', time: '15:45', status: 'RESOLVED', team: 'carlos', total: 19, affected: 3 }),
  filler({ code: 'INC-0030', order: 999, clientName: 'Colegio Alemán', zone: 'Iñaquito', motive: 'Cliente no disponible', date: '2026-12-08', time: '11:30', status: 'RESOLVED', team: 'diego', total: 21, affected: 21 }),
  filler({ code: 'INC-0029', order: 998, clientName: 'Hotel Costa Azul', zone: 'El Ejido', motive: 'Producto incorrecto', date: '2026-12-05', time: '14:25', status: 'RESOLVED', team: 'marco', total: 9, affected: 1 }),
];

export const MOCK_INCIDENTS: Incident[] = [...DETAILED_SEEDS, ...FILLER_SEEDS]
  .map(buildIncident)
  .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
