// frontend/src/features/logistics/stores/control-center-store.ts

import { create } from 'zustand';
import type { PreparationOrder } from '@/features/warehouse/preparation/types/preparation.types';
import { LOGISTICS_TEAMS } from '../data/control-center.mock';
import type {
  CreateRoutePayload,
  DeliveryConfirmationPayload,
  Dispatch,
  DispatchActivity,
  DispatchDeliveryEvidencePhoto,
  IncidentReportPayload,
  LogisticsRoute,
  PrepareDeliveryPayload,
  RescheduleDeliveryPayload,
} from '../types/logistics.types';
import {
  addMinutesToTime,
  formatLongDate,
  formatNumericDate,
  formatShortDate,
  startTimeOf,
} from '../utils/logistics-format';
import { BODEGA_COORDINATES } from '../utils/map-markers';

export interface ScheduleDeliveryResult {
  dispatch: Dispatch;
  route: LogisticsRoute;
}

export interface DeliveryConfirmationResult {
  dispatch: Dispatch;
  partial: boolean;
  deliveredUnits: number;
  missingUnits: number;
  totalUnits: number;
}

export interface IncidentReportResult {
  dispatch: Dispatch;
  affectedUnits: number;
}

export interface RescheduleDeliveryResult {
  dispatch: Dispatch;
  route: LogisticsRoute | null;
}

interface ControlCenterState {
  dispatches: Dispatch[];
  routes: LogisticsRoute[];
  syncedCompanyId: string | null;
  syncCompletedPickingOrders: (
    orders: PreparationOrder[],
    companyId: string | null
  ) => void;
  createRoute: (payload: CreateRoutePayload) => LogisticsRoute | null;
  scheduleDelivery: (
    payload: PrepareDeliveryPayload
  ) => ScheduleDeliveryResult | null;
  rescheduleDelivery: (
    payload: RescheduleDeliveryPayload
  ) => RescheduleDeliveryResult | null;
  markReadyForPickup: (dispatchId: string) => void;
  confirmPickupHandover: (dispatchId: string) => void;
  confirmPickup: (
    dispatchId: string,
    payload?: {
      notes?: string;
      photos?: DispatchDeliveryEvidencePhoto[];
    }
  ) => void;
  confirmDelivery: (
    dispatchId: string,
    payload?: DeliveryConfirmationPayload
  ) => DeliveryConfirmationResult | null;
  reportDeliveryIncident: (
    dispatchId: string,
    payload?: IncidentReportPayload
  ) => IncidentReportResult | null;
}

function removeDispatchFromRoute(
  routes: LogisticsRoute[],
  dispatches: Dispatch[],
  dispatch: Dispatch
): { routes: LogisticsRoute[]; dispatches: Dispatch[] } {
  if (!dispatch.routeId) {
    return { routes, dispatches };
  }
  const oldRoute = routes.find((route) => route.id === dispatch.routeId);
  if (!oldRoute) {
    return { routes, dispatches };
  }

  const remaining = dispatches
    .filter(
      (candidate) =>
        candidate.id !== dispatch.id &&
        candidate.routeId === oldRoute.id
    )
    .sort((a, b) => (a.routeStop ?? 999) - (b.routeStop ?? 999));
  const renumbered = remaining.map((candidate, index) => ({
    ...candidate,
    routeStop: index + 1,
  }));
  const byId = new Map(renumbered.map((candidate) => [candidate.id, candidate]));
  const nextDispatches = dispatches.map(
    (candidate) => byId.get(candidate.id) ?? candidate
  );

  const newTotal = remaining.length;
  const pathCoordinates = [...oldRoute.pathCoordinates];
  const lastCoordinate = pathCoordinates[pathCoordinates.length - 1];
  if (
    lastCoordinate &&
    lastCoordinate[0] === dispatch.coordinates[0] &&
    lastCoordinate[1] === dispatch.coordinates[1]
  ) {
    pathCoordinates.pop();
  }

  const updatedRoute: LogisticsRoute = {
    ...oldRoute,
    totalStops: newTotal,
    completedStops: Math.min(oldRoute.completedStops, newTotal),
    pathCoordinates,
    nextClient: remaining[0]?.clientName ?? oldRoute.nextClient,
    nextZone: remaining[0]?.zone ?? oldRoute.nextZone,
  };

  let nextRoutes = routes.map((route) =>
    route.id === oldRoute.id ? updatedRoute : route
  );
  if (newTotal === 0 && oldRoute.name.startsWith('Ruta individual')) {
    nextRoutes = nextRoutes.filter((route) => route.id !== oldRoute.id);
  }
  return { routes: nextRoutes, dispatches: nextDispatches };
}

const DEFAULT_DOCUMENTS = [
  { id: 'guide', label: 'Guía de remisión' },
  { id: 'order', label: 'Ver pedido' },
  { id: 'op', label: 'Ver orden OP' },
];

function buildDispatchFromPickingOrder(
  order: PreparationOrder,
  index: number
): Dispatch {
  const units =
    order.preparedUnits > 0 ? order.preparedUnits : order.authorizedUnits;
  const angle = (index * 67 * Math.PI) / 180;
  const ring = 1 + Math.floor(index / 6);
  const mapX = Math.max(12, Math.min(88, Math.round(50 + Math.cos(angle) * (14 * ring))));
  const mapY = Math.max(14, Math.min(76, Math.round(52 + Math.sin(angle) * (14 * ring))));
  const lngOffset = Math.cos(angle) * 0.028 * ring;
  const latOffset = Math.sin(angle) * 0.02 * ring;
  const codeSuffix = order.code
    .replace(/^#?OP-/i, '')
    .trim();
  const dispatchCode = codeSuffix
    ? `OD-${codeSuffix}`
    : `OD-${order.orderNumber.replace(/^#?PED-/i, '')}`;
  const locationLabel =
    order.deliverySector || order.deliveryCity || order.warehouseCity || 'Por definir';
  const completedDate = order.deliveryDate || new Date().toISOString().slice(0, 10);

  return {
    id: order.id,
    code: dispatchCode,
    orderNumber: order.orderNumber,
    orderCode: order.code,
    clientName: order.customerName,
    phone: order.customerPhone || 'Sin teléfono',
    zone: locationLabel,
    deliveryCity: order.deliveryCity || order.warehouseCity || 'Por definir',
    addressLine: order.deliveryAddress || 'Dirección por confirmar',
    addressReference: order.notes || '',
    date: completedDate,
    warehouseCode: order.warehouseCode || 'SIN-BOD',
    warehouseCity: order.warehouseCity || order.warehouseName || 'Bodega',
    timeWindow: order.deliveryTimeWindow ?? null,
    estimatedArrival: null,
    delayMinutes: null,
    units,
    status: 'TO_SCHEDULE',
    teamId: null,
    teamName: null,
    vehicleName: null,
    routeId: null,
    products: order.items.map((item) => ({
      id: item.id ?? item.itemId,
      name: item.productName,
      sku: item.variantSku,
      quantity:
        item.preparedQuantity !== undefined && item.preparedQuantity > 0
          ? item.preparedQuantity
          : item.authorizedQuantity,
    })),
    documents: DEFAULT_DOCUMENTS,
    activity: [
      {
        id: `${order.id}-prepared`,
        title: 'Preparación completada',
        description: `La orden ${order.code} completó su picking (${units} uds.) y está lista para despacho.`,
        at: formatShortDate(completedDate),
        tone: 'success',
      },
      {
        id: `${order.id}-pending-schedule`,
        title: 'Pendiente de programación',
        description: 'Lista para asignar ruta y horario en Centro de Control.',
        at: formatShortDate(completedDate),
        tone: 'info',
      },
    ],
    mapPosition: { x: mapX, y: mapY },
    coordinates: [
      BODEGA_COORDINATES[0] + lngOffset,
      BODEGA_COORDINATES[1] + latOffset,
    ],
  };
}

export const useControlCenterStore = create<ControlCenterState>()((set, get) => ({
  dispatches: [],
  routes: [],
  syncedCompanyId: null,

  syncCompletedPickingOrders: (orders, companyId) => {
    const state = get();
    const isSameCompany = state.syncedCompanyId === companyId;
    const existingDispatches = isSameCompany ? state.dispatches : [];
    const nextRoutes = isSameCompany ? state.routes : [];
    const existingById = new Map(
      existingDispatches.map((dispatch) => [dispatch.id, dispatch])
    );

    const completed = orders.filter((order) => order.status === 'READY');
    const seenIds = new Set<string>();
    const nextDispatches: Dispatch[] = [];

    completed.forEach((order, index) => {
      seenIds.add(order.id);
      const existing = existingById.get(order.id);
      if (existing && existing.status !== 'TO_SCHEDULE') {
        nextDispatches.push(existing);
      } else {
        nextDispatches.push(buildDispatchFromPickingOrder(order, index));
      }
    });

    for (const existing of existingDispatches) {
      if (!seenIds.has(existing.id) && existing.status !== 'TO_SCHEDULE') {
        nextDispatches.push(existing);
      }
    }

    set({
      dispatches: nextDispatches,
      routes: nextRoutes,
      syncedCompanyId: companyId,
    });
  },

  createRoute: (payload) => {
    const state = get();
    const team = LOGISTICS_TEAMS.find(
      (candidate) => candidate.id === payload.teamId
    );
    const name = payload.name.trim();
    if (!team || !name || !payload.date || !payload.warehouseCode) {
      return null;
    }
    const dayNumber = Number(payload.date.slice(8, 10));
    let sequence = state.routes.length + 1;
    let code = `RT-${String(dayNumber || sequence).padStart(4, '0')}-${String(
      sequence
    ).padStart(2, '0')}`;
    while (
      state.routes.some(
        (route) => route.id === code || route.code === code
      )
    ) {
      sequence += 1;
      code = `RT-${String(dayNumber || sequence).padStart(
        4,
        '0'
      )}-${String(sequence).padStart(2, '0')}`;
    }
    const route: LogisticsRoute = {
      id: code,
      code,
      name,
      status: 'PENDING',
      driverName: team.driverName,
      vehicleName: team.vehicleName,
      teamId: team.id,
      startTime: payload.startTime || '08:00',
      completedStops: 0,
      totalStops: 0,
      nextClient: 'Sin entregas asignadas',
      nextZone: payload.warehouseCode,
      estimatedArrival: null,
      estimatedDelayMinutes: null,
      locationUpdatedAgo: null,
      locationOutdatedAgo: null,
      date: payload.date,
      warehouseCode: payload.warehouseCode,
      mapPath: 'M 50 84',
      labelPosition: { x: 50, y: 78 },
      pathCoordinates: [BODEGA_COORDINATES],
      labelCoordinates: [
        BODEGA_COORDINATES[0] + 0.004,
        BODEGA_COORDINATES[1] + 0.002,
      ],
    };
    set({ routes: [...state.routes, route] });
    return route;
  },

  scheduleDelivery: (payload) => {
    const state = get();
    const original = state.dispatches.find(
      (dispatch) => dispatch.id === payload.dispatchId
    );
    if (
      !original ||
      (original.status !== 'TO_SCHEDULE' && original.status !== 'SCHEDULED')
    ) {
      return null;
    }

    const isReschedule = original.status === 'SCHEDULED';
    const team =
      LOGISTICS_TEAMS.find((candidate) => candidate.id === payload.teamId) ??
      null;
    const teamName = team?.driverName ?? null;
    const vehicleName = team?.vehicleName ?? null;

    let routes = [...state.routes];
    let dispatches = [...state.dispatches];
    let targetRoute: LogisticsRoute;
    let routeStop: number;

    if (payload.routeMode === 'existing') {
      const existing = routes.find(
        (route) =>
          route.id === payload.routeId && route.status !== 'COMPLETED'
      );
      if (!existing) {
        return null;
      }

      if (isReschedule && original.routeId === existing.id) {
        targetRoute = existing;
        routeStop = original.routeStop ?? existing.totalStops;
      } else {
        if (isReschedule) {
          const removed = removeDispatchFromRoute(
            routes,
            dispatches,
            original
          );
          routes = removed.routes;
          dispatches = removed.dispatches;
        }
        const target = routes.find(
          (route) =>
            route.id === payload.routeId && route.status !== 'COMPLETED'
        );
        if (!target) {
          return null;
        }
        routeStop = target.totalStops + 1;
        targetRoute = {
          ...target,
          totalStops: routeStop,
          nextClient: original.clientName,
          nextZone: original.zone,
          mapPath: `${target.mapPath} L ${original.mapPosition.x} ${original.mapPosition.y}`,
          pathCoordinates: [...target.pathCoordinates, original.coordinates],
        };
        routes = routes.map((route) =>
          route.id === target.id ? targetRoute : route
        );
      }
    } else {
      if (isReschedule && original.routeId) {
        const removed = removeDispatchFromRoute(routes, dispatches, original);
        routes = removed.routes;
        dispatches = removed.dispatches;
      }
      const sequence = routes.length + 1;
      const dayNumber = Number(payload.date.slice(8, 10));
      const code = `RT-${String(dayNumber || sequence).padStart(4, '0')}-${String(
        sequence
      ).padStart(2, '0')}`;
      const midpointMap = {
        x: (50 + original.mapPosition.x) / 2,
        y: (84 + original.mapPosition.y) / 2,
      };
      const midpointCoordinates: [number, number] = [
        (BODEGA_COORDINATES[0] + original.coordinates[0]) / 2,
        (BODEGA_COORDINATES[1] + original.coordinates[1]) / 2,
      ];
      targetRoute = {
        id: code,
        code,
        name: `Ruta individual ${original.clientName}`,
        status: 'PENDING',
        driverName: teamName ?? 'Sin asignar',
        vehicleName: vehicleName ?? 'Vehículo por asignar',
        teamId: payload.teamId ?? '',
        startTime: payload.timeFrom,
        completedStops: 0,
        totalStops: 1,
        nextClient: original.clientName,
        nextZone: original.zone,
        estimatedArrival: null,
        estimatedDelayMinutes: null,
        locationUpdatedAgo: null,
        locationOutdatedAgo: null,
        date: payload.date,
        warehouseCode: original.warehouseCode,
        mapPath: `M 50 84 L ${original.mapPosition.x} ${original.mapPosition.y}`,
        labelPosition: midpointMap,
        pathCoordinates: [BODEGA_COORDINATES, original.coordinates],
        labelCoordinates: midpointCoordinates,
      };
      routes = [...routes, targetRoute];
      routeStop = 1;
    }

    const timeWindow = `${payload.timeFrom}-${payload.timeTo}`;
    const scheduleEntry: DispatchActivity = {
      id: `${original.id}-${isReschedule ? 'rescheduled' : 'scheduled'}-${Date.now()}`,
      title: isReschedule
        ? 'Reprogramación confirmada'
        : 'Programación confirmada',
      description: `Entrega programada para ${formatLongDate(
        payload.date
      )} de ${payload.timeFrom} a ${payload.timeTo}.${
        payload.notes ? ` Observaciones: ${payload.notes}` : ''
      }`,
      at: `${formatShortDate(payload.date)} · ${timeWindow}`,
      tone: 'info',
    };
    const preparationEntry: DispatchActivity = {
      id: `${original.id}-prepared-${Date.now()}`,
      title: 'Preparación completada',
      description:
        'La orden de preparación está lista para despacho en bodega.',
      at: `${formatShortDate(payload.date)} · ${payload.timeFrom}`,
      tone: 'info',
    };

    const updatedDispatch: Dispatch = {
      ...original,
      date: payload.date,
      status: 'SCHEDULED',
      timeWindow,
      estimatedArrival: null,
      delayMinutes: null,
      teamId: payload.teamId,
      teamName,
      vehicleName,
      routeId: targetRoute.id,
      routeStop,
      mapLabel: String(routeStop),
      activity: isReschedule
        ? [scheduleEntry, ...original.activity]
        : [preparationEntry, scheduleEntry, ...original.activity],
    };

    set({
      dispatches: dispatches.map((dispatch) =>
        dispatch.id === updatedDispatch.id ? updatedDispatch : dispatch
      ),
      routes,
    });

    return { dispatch: updatedDispatch, route: targetRoute };
  },

  rescheduleDelivery: (payload) => {
    const state = get();
    const dispatch = state.dispatches.find(
      (candidate) => candidate.id === payload.dispatchId
    );
    if (
      !dispatch ||
      (dispatch.status !== 'SCHEDULED' && dispatch.status !== 'IN_ROUTE')
    ) {
      return null;
    }

    const team =
      LOGISTICS_TEAMS.find((candidate) => candidate.id === payload.teamId) ??
      null;
    const teamName = team?.driverName ?? null;
    const vehicleName = team?.vehicleName ?? null;

    let routes = [...state.routes];
    let dispatches = [...state.dispatches];
    let targetRoute: LogisticsRoute | null = null;
    let routeStop: number | undefined;
    const oldRouteId = dispatch.routeId;

    if (payload.routeMode === 'existing') {
      const existing = routes.find(
        (route) =>
          route.id === payload.routeId && route.status !== 'COMPLETED'
      );
      if (!existing) {
        return null;
      }
      if (oldRouteId === existing.id) {
        targetRoute = existing;
        routeStop = dispatch.routeStop ?? existing.totalStops;
      } else {
        if (oldRouteId) {
          const removed = removeDispatchFromRoute(
            routes,
            dispatches,
            dispatch
          );
          routes = removed.routes;
          dispatches = removed.dispatches;
        }
        const target = routes.find(
          (route) =>
            route.id === payload.routeId && route.status !== 'COMPLETED'
        );
        if (!target) {
          return null;
        }
        routeStop = target.totalStops + 1;
        const nextTargetRoute: LogisticsRoute = {
          ...target,
          totalStops: routeStop,
          nextClient: dispatch.clientName,
          nextZone: dispatch.zone,
          mapPath: `${target.mapPath} L ${dispatch.mapPosition.x} ${dispatch.mapPosition.y}`,
          pathCoordinates: [...target.pathCoordinates, dispatch.coordinates],
        };
        targetRoute = nextTargetRoute;
        routes = routes.map((route) =>
          route.id === target.id ? nextTargetRoute : route
        );
      }
    } else {
      if (oldRouteId) {
        const removed = removeDispatchFromRoute(
          routes,
          dispatches,
          dispatch
        );
        routes = removed.routes;
        dispatches = removed.dispatches;
      }
      if (payload.routeMode === 'individual') {
        const sequence = routes.length + 1;
        const dayNumber = Number(payload.newDate.slice(8, 10));
        const code = `RT-${String(dayNumber || sequence).padStart(
          4,
          '0'
        )}-${String(sequence).padStart(2, '0')}`;
        const midpointMap = {
          x: (50 + dispatch.mapPosition.x) / 2,
          y: (84 + dispatch.mapPosition.y) / 2,
        };
        const midpointCoordinates: [number, number] = [
          (BODEGA_COORDINATES[0] + dispatch.coordinates[0]) / 2,
          (BODEGA_COORDINATES[1] + dispatch.coordinates[1]) / 2,
        ];
        targetRoute = {
          id: code,
          code,
          name: `Ruta individual ${dispatch.clientName}`,
          status: 'PENDING',
          driverName: teamName ?? 'Sin asignar',
          vehicleName: vehicleName ?? 'Vehículo por asignar',
          teamId: payload.teamId ?? '',
          startTime: payload.timeFrom,
          completedStops: 0,
          totalStops: 1,
          nextClient: dispatch.clientName,
          nextZone: dispatch.zone,
          estimatedArrival: null,
          estimatedDelayMinutes: null,
          locationUpdatedAgo: null,
          locationOutdatedAgo: null,
          date: payload.newDate,
          warehouseCode: dispatch.warehouseCode,
          mapPath: `M 50 84 L ${dispatch.mapPosition.x} ${dispatch.mapPosition.y}`,
          labelPosition: midpointMap,
          pathCoordinates: [BODEGA_COORDINATES, dispatch.coordinates],
          labelCoordinates: midpointCoordinates,
        };
        routes = [...routes, targetRoute];
        routeStop = 1;
      }
    }

    const timeWindow = `${payload.timeFrom}-${payload.timeTo}`;
    const custodyLabel =
      payload.custodyOption === 'keep'
        ? 'Mantener custodia con el equipo actual'
        : payload.custodyOption === 'return'
          ? 'Devolver mercadería a bodega'
          : payload.custodyOption === 'transfer'
            ? 'Transferir custodia a otro equipo'
            : null;
    const rescheduleEntry: DispatchActivity = {
      id: `${dispatch.id}-rescheduled-${Date.now()}`,
      title: 'Reprogramación confirmada',
      description: `Motivo: ${payload.reason}. ${payload.reasonDescription}. Nueva fecha: ${formatNumericDate(
        payload.newDate
      )} · ${payload.timeFrom}–${payload.timeTo}.${
        custodyLabel ? ` Custodia: ${custodyLabel}.` : ''
      }`,
      at: `${formatShortDate(payload.newDate)} · ${payload.timeFrom}`,
      tone: 'info',
    };
    const updatedDispatch: Dispatch = {
      ...dispatch,
      date: payload.newDate,
      status: dispatch.status === 'IN_ROUTE' ? 'SCHEDULED' : dispatch.status,
      timeWindow,
      teamId: payload.teamId,
      teamName,
      vehicleName,
      routeId: targetRoute ? targetRoute.id : null,
      routeStop,
      mapLabel: routeStop ? String(routeStop) : undefined,
      estimatedArrival: null,
      delayMinutes: null,
      activity: [rescheduleEntry, ...dispatch.activity],
    };

    set({
      dispatches: dispatches.map((candidate) =>
        candidate.id === updatedDispatch.id ? updatedDispatch : candidate
      ),
      routes,
    });

    return { dispatch: updatedDispatch, route: targetRoute };
  },

  markReadyForPickup: (dispatchId) =>
    set((state) => {
      const dispatch = state.dispatches.find(
        (candidate) => candidate.id === dispatchId
      );
      if (!dispatch || dispatch.status !== 'SCHEDULED') {
        return { dispatches: state.dispatches };
      }
      const entry: DispatchActivity = {
        id: `${dispatch.id}-ready-${Date.now()}`,
        title: 'Listo para retiro',
        description:
          'La orden de preparación fue completada y la mercadería está lista para retiro.',
        at: formatShortDate(dispatch.date),
        tone: 'info',
      };
      return {
        dispatches: state.dispatches.map((candidate) =>
          candidate.id === dispatchId
            ? {
                ...candidate,
                status: 'TO_PICK',
                activity: [entry, ...candidate.activity],
              }
            : candidate
        ),
      };
    }),

  confirmPickupHandover: (dispatchId) =>
    set((state) => {
      const dispatch = state.dispatches.find(
        (candidate) => candidate.id === dispatchId
      );
      if (!dispatch || dispatch.status !== 'TO_PICK') {
        return { dispatches: state.dispatches };
      }
      const entry: DispatchActivity = {
        id: `${dispatch.id}-handover-${Date.now()}`,
        title: 'Entrega al transportista confirmada',
        description: `La bodega confirmó la entrega de ${dispatch.units} unidades al transportista${
          dispatch.teamName ? ` ${dispatch.teamName}` : ''
        }. Recepción pendiente de confirmación.`,
        at: formatShortDate(dispatch.date),
        tone: 'success',
      };
      return {
        dispatches: state.dispatches.map((candidate) =>
          candidate.id === dispatchId
            ? {
                ...candidate,
                status: 'HANDED_OVER',
                activity: [entry, ...candidate.activity],
              }
            : candidate
        ),
      };
    }),

  confirmPickup: (dispatchId, payload) =>
    set((state) => {
      const dispatch = state.dispatches.find(
        (candidate) => candidate.id === dispatchId
      );
      if (!dispatch || dispatch.status !== 'HANDED_OVER') {
        return { dispatches: state.dispatches };
      }
      const confirmedTime = addMinutesToTime(
        startTimeOf(dispatch.timeWindow),
        12
      );
      const estimatedArrival = addMinutesToTime(
        startTimeOf(dispatch.timeWindow),
        15
      );
      const photos = payload?.photos ?? [];
      const notes = payload?.notes?.trim() || null;
      const photosLabel =
        photos.length > 0
          ? ` · ${photos.length} evidencia${
              photos.length === 1 ? '' : 's'
            } fotográfica${photos.length === 1 ? '' : 's'}`
          : '';
      const receptionEntry: DispatchActivity = {
        id: `${dispatch.id}-reception-${Date.now()}`,
        title: 'Recepción confirmada por el transportista',
        description: `${dispatch.units} unidades recibidas${photosLabel}.${
          notes ? ` Observaciones: ${notes}` : ''
        }`,
        at: `${formatShortDate(dispatch.date)} · ${confirmedTime}`,
        tone: 'success',
      };
      const inRouteEntry: DispatchActivity = {
        id: `${dispatch.id}-in-route-${Date.now()}`,
        title: 'Entrega en ruta',
        description:
          'El transportista confirmó la recepción e inició el recorrido hacia el destino.',
        at: `${formatShortDate(dispatch.date)} · ${startTimeOf(
          dispatch.timeWindow
        )}`,
        tone: 'info',
      };
      const baseActivity = dispatch.activity.filter(
        (entry) => entry.title !== 'Preparación completada'
      );

      return {
        dispatches: state.dispatches.map((candidate) =>
          candidate.id === dispatchId
            ? {
                ...candidate,
                status: 'IN_ROUTE',
                estimatedArrival,
                delayMinutes: null,
                pickupReception: {
                  confirmedAt: `${formatNumericDate(
                    dispatch.date
                  )} · ${confirmedTime}`,
                  confirmedBy: dispatch.teamName ?? 'Transportista',
                  notes,
                  photos,
                },
                activity: [inRouteEntry, receptionEntry, ...baseActivity],
              }
            : candidate
        ),
      };
    }),

  confirmDelivery: (dispatchId, payload) => {
    const state = get();
    const dispatch = state.dispatches.find(
      (candidate) => candidate.id === dispatchId
    );
    if (!dispatch || dispatch.status !== 'IN_ROUTE') {
      return null;
    }

    const totalExpected = dispatch.products.reduce(
      (sum, product) => sum + product.quantity,
      0
    );
    const deliveredByProduct: Record<string, number> = {};
    for (const product of dispatch.products) {
      const requested =
        payload?.quantities.find((item) => item.productId === product.id)
          ?.delivered ?? product.quantity;
      deliveredByProduct[product.id] = Math.max(
        0,
        Math.min(product.quantity, Math.trunc(Number(requested) || 0))
      );
    }
    const totalDelivered = dispatch.products.reduce(
      (sum, product) => sum + (deliveredByProduct[product.id] ?? 0),
      0
    );
    const missingUnits = Math.max(0, totalExpected - totalDelivered);
    const deliveredAt = addMinutesToTime(
      startTimeOf(dispatch.timeWindow),
      18
    );
    const recipientName =
      payload?.recipient.name.trim() || dispatch.clientName;
    const photos = payload?.evidencePhotos ?? [];
    const signatureDataUrl = payload?.signatureDataUrl ?? null;
    const observations = payload?.observations.trim() || null;
    const evidence = {
      photoCount: payload ? photos.length : 2,
      signer: recipientName,
      signedAt: deliveredAt,
      photos: photos.map((photo) => ({
        id: photo.id,
        label: photo.label,
        time: photo.time,
        dataUrl: photo.dataUrl ?? null,
      })),
      signatureDataUrl,
    };

    if (missingUnits > 0) {
      const affectedProduct = dispatch.products.find(
        (product) =>
          (deliveredByProduct[product.id] ?? 0) < product.quantity
      );
      const reason = payload?.differenceReason ?? 'Producto dañado';
      const observation =
        observations ??
        'La mercadería presenta diferencias durante la entrega.';
      const incidentEntry: DispatchActivity = {
        id: `${dispatch.id}-partial-${Date.now()}`,
        title: 'Incidencia reportada',
        description: `Entrega parcial: ${totalDelivered} de ${totalExpected} unidades entregadas. Motivo: ${reason}.`,
        at: `${formatShortDate(dispatch.date)} · ${deliveredAt}`,
        tone: 'warning',
      };
      const hasInRouteEvent = dispatch.activity.some(
        (entry) => entry.title === 'Entrega en ruta'
      );
      const activity = hasInRouteEvent
        ? dispatch.activity.map((entry) =>
            entry.title === 'Entrega en ruta' ? incidentEntry : entry
          )
        : [incidentEntry, ...dispatch.activity];
      const updatedDispatch: Dispatch = {
        ...dispatch,
        status: 'INCIDENT',
        delayMinutes: null,
        incidentInfo: {
          type: reason,
          date: formatNumericDate(dispatch.date),
          time: deliveredAt,
          reportedBy: dispatch.teamName ?? 'Sin asignar',
          observation,
          deliveredUnits: totalDelivered,
          affectedUnits: missingUnits,
          custodyUnits: missingUnits,
          resolutionStatus: 'PENDING',
          evidence: (
            photos.length > 0
              ? photos
              : [
                  {
                    id: `${dispatch.id}-partial-evidence`,
                    label: affectedProduct?.name ?? 'Evidencia fotográfica',
                    time: deliveredAt,
                  },
                ]
          ).map((photo) => ({
            id: photo.id,
            label: photo.label,
            time: photo.time,
          })),
        },
        deliveryConfirmation: {
          deliveredAt,
          deliveredUnits: totalDelivered,
          receivedBy: recipientName,
          deliveredBy: dispatch.teamName ?? 'Sin asignar',
          evidence,
          observations,
        },
        activity,
      };
      set({
        dispatches: state.dispatches.map((candidate) =>
          candidate.id === dispatchId ? updatedDispatch : candidate
        ),
      });
      return {
        dispatch: updatedDispatch,
        partial: true,
        deliveredUnits: totalDelivered,
        missingUnits,
        totalUnits: totalExpected,
      };
    }

    const deliveredEntry: DispatchActivity = {
      id: `${dispatch.id}-delivered-${Date.now()}`,
      title: 'Entrega completada',
      description: `Entrega completada: ${totalDelivered} unidades entregadas a ${recipientName}.`,
      at: `${formatShortDate(dispatch.date)} · ${deliveredAt}`,
      tone: 'success',
    };
    const updatedDispatch: Dispatch = {
      ...dispatch,
      status: 'DELIVERED',
      delayMinutes: null,
      deliveryConfirmation: {
        deliveredAt,
        deliveredUnits: totalDelivered,
        receivedBy: recipientName,
        deliveredBy: dispatch.teamName ?? 'Sin asignar',
        evidence,
        observations,
      },
      activity: [deliveredEntry, ...dispatch.activity],
    };
    const routes = state.routes.map((route) =>
      route.id === dispatch.routeId
        ? {
            ...route,
            completedStops: Math.min(
              route.totalStops,
              route.completedStops + 1
            ),
          }
        : route
    );
    set({
      dispatches: state.dispatches.map((candidate) =>
        candidate.id === dispatchId ? updatedDispatch : candidate
      ),
      routes,
    });
    return {
      dispatch: updatedDispatch,
      partial: false,
      deliveredUnits: totalDelivered,
      missingUnits: 0,
      totalUnits: totalExpected,
    };
  },

  reportDeliveryIncident: (dispatchId, payload) => {
    const state = get();
    const dispatch = state.dispatches.find(
      (candidate) => candidate.id === dispatchId
    );
    if (!dispatch || dispatch.status !== 'IN_ROUTE') {
      return null;
    }
    const totalUnits = dispatch.products.reduce(
      (sum, product) => sum + product.quantity,
      0
    );
    const time = addMinutesToTime(startTimeOf(dispatch.timeWindow), 15);
    const motive = payload?.motive ?? 'Cliente no disponible';
    const observation =
      payload?.description ??
      'No fue posible contactar al cliente al llegar al destino.';
    const affectsWhole = payload ? payload.affectsWholeDispatch : true;
    let affectedUnits = totalUnits;
    if (payload && !affectsWhole) {
      affectedUnits = payload.affectedProducts.reduce((sum, item) => {
        const product = dispatch.products.find(
          (candidate) => candidate.id === item.productId
        );
        if (!product) return sum;
        return (
          sum +
          Math.max(0, Math.min(product.quantity, Math.trunc(item.quantity)))
        );
      }, 0);
    }
    if (affectedUnits <= 0) {
      affectedUnits = totalUnits;
    }
    const photos = payload?.photos ?? [];
    const incidentInfo = {
      type: motive,
      date: formatNumericDate(dispatch.date),
      time,
      reportedBy: dispatch.teamName ?? 'Sin asignar',
      observation,
      deliveredUnits: 0,
      affectedUnits,
      custodyUnits: totalUnits,
      resolutionStatus: 'PENDING' as const,
      evidence: (
        photos.length > 0
          ? photos.map((photo) => ({
              id: photo.id,
              label: photo.label,
              time: photo.time,
            }))
          : [
              {
                id: `${dispatch.id}-incident-evidence`,
                label: 'Puerta cerrada',
                time,
              },
            ]
      ),
    };
    const incidentEntry: DispatchActivity = {
      id: `${dispatch.id}-incident-${Date.now()}`,
      title: 'Incidencia reportada',
      description: `${motive}: ${observation}`,
      at: `${formatShortDate(dispatch.date)} · ${time}`,
      tone: 'warning',
    };
    const hasInRouteEvent = dispatch.activity.some(
      (entry) => entry.title === 'Entrega en ruta'
    );
    const activity = hasInRouteEvent
      ? dispatch.activity.map((entry) =>
          entry.title === 'Entrega en ruta' ? incidentEntry : entry
        )
      : [incidentEntry, ...dispatch.activity];
    const updatedDispatch: Dispatch = {
      ...dispatch,
      status: 'INCIDENT',
      delayMinutes: null,
      incidentInfo,
      activity,
    };
    set({
      dispatches: state.dispatches.map((candidate) =>
        candidate.id === dispatchId ? updatedDispatch : candidate
      ),
    });
    return { dispatch: updatedDispatch, affectedUnits };
  },
}));
