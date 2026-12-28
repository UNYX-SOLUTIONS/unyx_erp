// frontend/src/features/logistics/stores/control-center-store.ts

import { create } from 'zustand';
import {
  LOGISTICS_TEAMS,
  MOCK_DISPATCHES,
  MOCK_ROUTES,
} from '../data/control-center.mock';
import type {
  Dispatch,
  DispatchActivity,
  LogisticsRoute,
  PrepareDeliveryPayload,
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

interface ControlCenterState {
  dispatches: Dispatch[];
  routes: LogisticsRoute[];
  scheduleDelivery: (
    payload: PrepareDeliveryPayload
  ) => ScheduleDeliveryResult | null;
  markReadyForPickup: (dispatchId: string) => void;
  confirmPickup: (dispatchId: string) => void;
  confirmDelivery: (dispatchId: string) => void;
  reportDeliveryIncident: (dispatchId: string) => void;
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

export const useControlCenterStore = create<ControlCenterState>()((set, get) => ({
  dispatches: MOCK_DISPATCHES,
  routes: MOCK_ROUTES,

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

  confirmPickup: (dispatchId) =>
    set((state) => {
      const dispatch = state.dispatches.find(
        (candidate) => candidate.id === dispatchId
      );
      if (!dispatch || dispatch.status !== 'TO_PICK') {
        return { dispatches: state.dispatches };
      }
      const estimatedArrival = addMinutesToTime(
        startTimeOf(dispatch.timeWindow),
        15
      );
      const inRouteEntry: DispatchActivity = {
        id: `${dispatch.id}-in-route-${Date.now()}`,
        title: 'Entrega en ruta',
        description: 'El equipo inició el recorrido hacia el destino.',
        at: `${formatShortDate(dispatch.date)} · ${startTimeOf(
          dispatch.timeWindow
        )}`,
        tone: 'info',
      };
      const withoutPreparation = dispatch.activity.filter(
        (entry) => entry.title !== 'Preparación completada'
      );
      const hasReady = withoutPreparation.some(
        (entry) => entry.title === 'Listo para retiro'
      );
      const baseActivity = hasReady
        ? withoutPreparation.map((entry) =>
            entry.title === 'Listo para retiro'
              ? {
                  ...entry,
                  title: 'Retiro de bodega confirmado',
                  description:
                    'La mercadería fue recibida por el transportista.',
                }
              : entry
          )
        : [
            {
              id: `${dispatch.id}-pickup-${Date.now()}`,
              title: 'Retiro de bodega confirmado',
              description:
                'La mercadería fue recibida por el transportista.',
              at: formatShortDate(dispatch.date),
              tone: 'info' as const,
            },
            ...withoutPreparation,
          ];

      return {
        dispatches: state.dispatches.map((candidate) =>
          candidate.id === dispatchId
            ? {
                ...candidate,
                status: 'IN_ROUTE',
                estimatedArrival,
                delayMinutes: null,
                activity: [inRouteEntry, ...baseActivity],
              }
            : candidate
        ),
      };
    }),

  confirmDelivery: (dispatchId) =>
    set((state) => {
      const dispatch = state.dispatches.find(
        (candidate) => candidate.id === dispatchId
      );
      if (!dispatch || dispatch.status !== 'IN_ROUTE') {
        return { dispatches: state.dispatches };
      }
      const deliveredAt = addMinutesToTime(
        startTimeOf(dispatch.timeWindow),
        18
      );
      const entry: DispatchActivity = {
        id: `${dispatch.id}-delivered-${Date.now()}`,
        title: 'Entrega completada',
        description: `El cliente ${dispatch.clientName} recibió ${dispatch.units} unidades.`,
        at: `${formatShortDate(dispatch.date)} · ${deliveredAt}`,
        tone: 'success',
      };
      return {
        dispatches: state.dispatches.map((candidate) =>
          candidate.id === dispatchId
            ? {
                ...candidate,
                status: 'DELIVERED',
                delayMinutes: null,
                deliveryConfirmation: {
                  deliveredAt,
                  deliveredUnits: candidate.units,
                  receivedBy: candidate.clientName,
                  deliveredBy: candidate.teamName ?? 'Sin asignar',
                  evidence: {
                    photoCount: 2,
                    signer: candidate.clientName,
                    signedAt: deliveredAt,
                  },
                },
                activity: [entry, ...candidate.activity],
              }
            : candidate
        ),
      };
    }),

  reportDeliveryIncident: (dispatchId) =>
    set((state) => {
      const dispatch = state.dispatches.find(
        (candidate) => candidate.id === dispatchId
      );
      if (!dispatch || dispatch.status !== 'IN_ROUTE') {
        return { dispatches: state.dispatches };
      }
      const time = addMinutesToTime(startTimeOf(dispatch.timeWindow), 15);
      const observation =
        'No fue posible contactar al cliente al llegar al destino.';
      const incidentEntry: DispatchActivity = {
        id: `${dispatch.id}-incident-${Date.now()}`,
        title: 'Incidencia reportada',
        description: observation,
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

      return {
        dispatches: state.dispatches.map((candidate) =>
          candidate.id === dispatchId
            ? {
                ...candidate,
                status: 'INCIDENT',
                delayMinutes: null,
                incidentInfo: {
                  type: 'Cliente no disponible',
                  date: formatNumericDate(candidate.date),
                  time,
                  reportedBy: candidate.teamName ?? 'Sin asignar',
                  observation,
                  deliveredUnits: 0,
                  custodyUnits: candidate.units,
                  resolutionStatus: 'PENDING',
                  evidence: [
                    {
                      id: `${candidate.id}-incident-evidence`,
                      label: 'Puerta cerrada',
                      time,
                    },
                  ],
                },
                activity,
              }
            : candidate
        ),
      };
    }),
}));
