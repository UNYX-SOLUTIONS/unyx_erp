import { create } from 'zustand';
import { MOCK_INCIDENTS } from '../data/incidents.mock';
import type {
  Incident,
  IncidentAction,
  IncidentActivity,
} from '../types/incidents.types';
import {
  formatNumericDate,
  formatShortDate,
} from '../utils/logistics-format';
import {
  buildResolutionObservation,
  INCIDENT_ACTION_LABEL,
  INCIDENT_ACTION_ORDER,
  isDamagedProduct,
  isIncidentResolvable,
  nextOrderCode,
} from '../utils/incidents';

interface ResolutionPlanPayload {
  responsible: string;
  observations: string;
  actions: IncidentAction[];
}

interface IncidentStore {
  incidents: Incident[];
  createResolutionPlan: (
    incidentId: string,
    payload: ResolutionPlanPayload
  ) => Incident | null;
  executeAction: (incidentId: string, actionId: string) => Incident | null;
  completeAllActions: (incidentId: string) => Incident | null;
  resolveIncident: (incidentId: string) => Incident | null;
}

let activityCounter = 0;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function nowInfo(): { numeric: string; time: string; shortAt: string } {
  const now = new Date();
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return {
    numeric: formatNumericDate(date),
    time,
    shortAt: `${formatShortDate(date)} · ${time}`,
  };
}

function activityEntry(
  incident: Incident,
  suffix: string,
  title: string,
  description: string,
  tone: IncidentActivity['tone'],
  at?: string
): IncidentActivity {
  activityCounter += 1;
  return {
    id: `${incident.code}-${suffix}-${activityCounter}`,
    title,
    description,
    at: at ?? nowInfo().shortAt,
    tone,
  };
}

function applyActionStep(incident: Incident, actionId: string): Incident | null {
  const action = incident.resolution.actions.find(
    (candidate) => candidate.id === actionId
  );
  if (!action || action.status === 'EXECUTED') {
    return null;
  }

  const now = nowInfo();
  let nextAction: IncidentAction = action;
  let event: IncidentActivity | null = null;
  let nextTeam = incident.team;
  let nextRoute = incident.route;
  let nextCustody = incident.custody;

  if (action.type === 'CONTINUE_DELIVERY') {
    const delivered = action.quantities.reduce(
      (sum, item) => sum + item.quantity,
      0
    );
    nextAction = {
      ...action,
      status: 'EXECUTED',
      totalDelivered: delivered,
      executedAt: `${now.numeric} — ${now.time}`,
      executedBy: incident.team.driverName,
      evidenceRegistered: true,
      signatureRegistered: true,
    };
    event = activityEntry(
      incident,
      `exec-${action.id}`,
      'Entrega de mercadería registrada',
      `${delivered} unidades entregadas al cliente con evidencias fotográficas y firma del receptor.`,
      'success',
      now.shortAt
    );
  } else if (action.type === 'RESCHEDULE') {
    const newDate = action.newDate ?? incident.date;
    const timeFrom = action.timeFrom ?? '10:00';
    const timeTo = action.timeTo ?? '11:00';
    nextAction = {
      ...action,
      status: 'EXECUTED',
      executedAt: `${now.numeric} — ${now.time}`,
      executedBy: incident.resolution.responsible ?? 'Logística',
    };
    if (action.teamId) {
      nextTeam = {
        id: action.teamId,
        driverName: action.teamName ?? incident.team.driverName,
        vehicleName: action.vehicleName ?? incident.team.vehicleName,
      };
    }
    if (
      action.routeMode === 'existing' &&
      action.routeCode &&
      action.routeName
    ) {
      nextRoute = { code: action.routeCode, name: action.routeName };
    }
    const custodyLabel =
      action.custodyOption === 'return'
        ? 'Devolución a bodega programada'
        : action.custodyOption === 'transfer'
          ? `Transferida a ${nextTeam.driverName}`
          : 'Equipo de entrega';
    nextCustody = {
      ...incident.custody,
      responsible: nextTeam.driverName,
      vehicle: nextTeam.vehicleName,
      route: nextRoute
        ? `${nextRoute.name} — ${nextRoute.code}`
        : incident.custody.route,
      currentCustody: custodyLabel,
    };
    event = activityEntry(
      incident,
      `exec-${action.id}`,
      'Entrega reprogramada',
      `Nueva fecha ${formatNumericDate(newDate)} · ${timeFrom}–${timeTo} · ${
        nextTeam.driverName
      }. Custodia: ${custodyLabel.toLowerCase()}.`,
      'info',
      now.shortAt
    );
  } else if (action.type === 'RETURN_TO_WAREHOUSE') {
    const orderCode = action.orderCode ?? nextOrderCode(incident, 'OR');
    const damagedReturn = incident.products.some(
      (product) =>
        isDamagedProduct(incident, product) &&
        action.quantities.some(
          (item) => item.productId === product.id && item.quantity > 0
        )
    );
    const condition = damagedReturn
      ? 'Producto dañado'
      : 'Sin daños reportados';
    const inventoryStatus = damagedReturn
      ? 'No disponible — pendiente de evaluación'
      : 'Disponible para venta tras verificación';
    const receivedAt = `${now.numeric} — ${now.time}`;
    nextAction = {
      ...action,
      status: 'EXECUTED',
      orderCode,
      receivedAt,
      receivedCondition: condition,
      inventoryStatus,
      executedAt: receivedAt,
      executedBy: 'Bodega',
    };
    event = activityEntry(
      incident,
      `exec-${action.id}`,
      'Recepción en bodega confirmada',
      `Orden ${orderCode}: mercadería recibida en ${
        action.destinationWarehouseCode ?? incident.warehouse.code
      }. Condición: ${condition}.`,
      'success',
      now.shortAt
    );
  } else if (action.type === 'REPLACEMENT') {
    const orderCode = action.orderCode ?? nextOrderCode(incident, 'REP');
    if (action.replacementStage === 'DESPACHO') {
      const deliveredAt = `${now.numeric} — ${now.time}`;
      nextAction = {
        ...action,
        status: 'EXECUTED',
        orderCode,
        deliveredAt,
        executedAt: deliveredAt,
        executedBy: incident.team.driverName,
        evidenceRegistered: true,
        signatureRegistered: true,
      };
      event = activityEntry(
        incident,
        `exec-${action.id}`,
        'Reposición entregada',
        `Orden ${orderCode}: entrega de reposición completada con evidencias y firma del receptor.`,
        'success',
        now.shortAt
      );
    } else {
      nextAction = {
        ...action,
        orderCode,
        replacementStage: 'DESPACHO',
      };
      event = activityEntry(
        incident,
        `prepare-${action.id}`,
        'Reposición en despacho',
        `Orden ${orderCode}: la mercadería de reposición salió de bodega.`,
        'info',
        now.shortAt
      );
    }
  }

  if (!event) {
    return null;
  }

  return {
    ...incident,
    team: nextTeam,
    route: nextRoute,
    custody: nextCustody,
    resolution: {
      ...incident.resolution,
      actions: incident.resolution.actions.map((candidate) =>
        candidate.id === actionId ? nextAction : candidate
      ),
    },
    activity: [event, ...incident.activity],
  };
}

export const useIncidentStore = create<IncidentStore>((set, get) => ({
  incidents: MOCK_INCIDENTS,

  createResolutionPlan: (incidentId, payload) => {
    const current =
      get().incidents.find((incident) => incident.id === incidentId) ?? null;
    if (!current || current.status === 'RESOLVED') {
      return null;
    }
    const actions = [...payload.actions]
      .sort(
        (a, b) =>
          INCIDENT_ACTION_ORDER.indexOf(a.type) -
          INCIDENT_ACTION_ORDER.indexOf(b.type)
      )
      .map((action, index) => ({
        ...action,
        id: action.id || `${current.code}-action-${index + 1}`,
      }));
    const event = activityEntry(
      current,
      'plan',
      'Plan de resolución definido',
      `Responsable: ${payload.responsible}. Acciones: ${actions
        .map((action) => INCIDENT_ACTION_LABEL[action.type])
        .join(', ')}.`,
      'info'
    );
    const updated: Incident = {
      ...current,
      status: 'TO_EXECUTE',
      resolution: {
        ...current.resolution,
        responsible: payload.responsible,
        observations: payload.observations.trim(),
        definedAction: actions
          .map((action) => INCIDENT_ACTION_LABEL[action.type])
          .join(', '),
        actions,
        resolvedAt: null,
        resolvedTime: null,
        resolvedBy: null,
        resolutionObservations: null,
      },
      activity: [event, ...current.activity],
    };
    set((state) => ({
      incidents: state.incidents.map((incident) =>
        incident.id === incidentId ? updated : incident
      ),
    }));
    return updated;
  },

  executeAction: (incidentId, actionId) => {
    const current =
      get().incidents.find((incident) => incident.id === incidentId) ?? null;
    if (!current) {
      return null;
    }
    const updated = applyActionStep(current, actionId);
    if (!updated) {
      return null;
    }
    set((state) => ({
      incidents: state.incidents.map((incident) =>
        incident.id === incidentId ? updated : incident
      ),
    }));
    return updated;
  },

  completeAllActions: (incidentId) => {
    const start =
      get().incidents.find((incident) => incident.id === incidentId) ?? null;
    if (!start) {
      return null;
    }
    let current = start;
    let changed = false;
    for (let step = 0; step < 12; step += 1) {
      const pending = current.resolution.actions.find(
        (action) => action.status !== 'EXECUTED'
      );
      if (!pending) {
        break;
      }
      const next = applyActionStep(current, pending.id);
      if (!next) {
        break;
      }
      current = next;
      changed = true;
    }
    if (changed) {
      set((state) => ({
        incidents: state.incidents.map((incident) =>
          incident.id === incidentId ? current : incident
        ),
      }));
    }
    return current;
  },

  resolveIncident: (incidentId) => {
    const current =
      get().incidents.find((incident) => incident.id === incidentId) ?? null;
    if (
      !current ||
      current.status === 'RESOLVED' ||
      !isIncidentResolvable(current)
    ) {
      return null;
    }
    const now = nowInfo();
    const resolutionObservations =
      current.resolution.resolutionObservations ??
      buildResolutionObservation(current);
    const resolvedBy = current.resolution.responsible ?? 'Xavier Naranjo';
    const event = activityEntry(
      current,
      'resolved',
      'Incidencia resuelta',
      resolutionObservations,
      'success',
      now.shortAt
    );
    const updated: Incident = {
      ...current,
      status: 'RESOLVED',
      resolution: {
        ...current.resolution,
        resolvedAt: now.numeric,
        resolvedTime: now.time,
        resolvedBy,
        resolutionObservations,
      },
      activity: [event, ...current.activity],
    };
    set((state) => ({
      incidents: state.incidents.map((incident) =>
        incident.id === incidentId ? updated : incident
      ),
    }));
    return updated;
  },
}));
