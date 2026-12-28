// frontend/src/features/logistics/stores/control-center-store.ts

import { create } from 'zustand';
import {
  LOGISTICS_TEAMS,
  MOCK_DISPATCHES,
  MOCK_ROUTES,
} from '../data/control-center.mock';
import type {
  Dispatch,
  LogisticsRoute,
  PrepareDeliveryPayload,
} from '../types/logistics.types';
import { formatLongDate, formatShortDate } from '../utils/logistics-format';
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
}

export const useControlCenterStore = create<ControlCenterState>()((set, get) => ({
  dispatches: MOCK_DISPATCHES,
  routes: MOCK_ROUTES,
  scheduleDelivery: (payload) => {
    const state = get();
    const original = state.dispatches.find(
      (dispatch) => dispatch.id === payload.dispatchId
    );
    if (!original || original.status !== 'TO_SCHEDULE') {
      return null;
    }

    const team =
      LOGISTICS_TEAMS.find((candidate) => candidate.id === payload.teamId) ??
      null;
    const teamName = team?.driverName ?? null;
    const vehicleName = team?.vehicleName ?? null;

    let routes = state.routes;
    let targetRoute: LogisticsRoute;

    if (payload.routeMode === 'existing') {
      const existing = state.routes.find(
        (route) =>
          route.id === payload.routeId && route.status !== 'COMPLETED'
      );
      if (!existing) {
        return null;
      }
      targetRoute = {
        ...existing,
        totalStops: existing.totalStops + 1,
        mapPath: `${existing.mapPath} L ${original.mapPosition.x} ${original.mapPosition.y}`,
        pathCoordinates: [...existing.pathCoordinates, original.coordinates],
      };
      routes = state.routes.map((route) =>
        route.id === existing.id ? targetRoute : route
      );
    } else {
      const sequence = state.routes.length + 1;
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
      routes = [...state.routes, targetRoute];
    }

    const routeStop =
      payload.routeMode === 'existing' ? targetRoute.totalStops : 1;
    const timeWindow = `${payload.timeFrom}-${payload.timeTo}`;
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
      activity: [
        {
          id: `${original.id}-scheduled-${Date.now()}`,
          title: 'Programación confirmada',
          description: `Entrega programada para ${formatLongDate(
            payload.date
          )} de ${payload.timeFrom} a ${payload.timeTo}.${
            payload.notes ? ` Observaciones: ${payload.notes}` : ''
          }`,
          at: `${formatShortDate(payload.date)} · ${timeWindow}`,
          tone: 'info',
        },
        ...original.activity,
      ],
    };

    set({
      dispatches: state.dispatches.map((dispatch) =>
        dispatch.id === updatedDispatch.id ? updatedDispatch : dispatch
      ),
      routes,
    });

    return { dispatch: updatedDispatch, route: targetRoute };
  },
}));
