// frontend/src/features/warehouse/preparation/utils/preparation-activity.ts

export type PickingActivityKind = 'INCIDENT' | 'PREPARED' | 'LOCATIONS' | 'STARTED';

export interface PickingLocationBreakdownRow {
  locationId: string;
  code: string;
  assigned: number;
  prepared: number;
  pending: number;
  isRealLocation: boolean;
}

export interface PickingActivityEvent {
  id: string;
  kind: PickingActivityKind;
  timestamp: string;
  responsible: string;
  // INCIDENT
  incidentCode?: string;
  incidentType?: string;
  affectedUnits?: number;
  locationCode?: string;
  description?: string;
  incidentStatus?: string;
  evidenceNames?: string[];
  // PREPARED
  registeredUnits?: number;
  accumulatedPrepared?: number;
  totalRequired?: number;
  // LOCATIONS
  assignments?: Array<{ code: string; units: number }>;
  totalAssigned?: number;
}

export type PickingActivityMap = Record<string, PickingActivityEvent[]>;

const ACTIVITY_PREFIX = 'unyx:picking-activity:';

export function readPickingActivityMap(orderId: string): PickingActivityMap {
  if (typeof window === 'undefined' || !orderId) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(`${ACTIVITY_PREFIX}${orderId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as PickingActivityMap)
      : {};
  } catch {
    return {};
  }
}

export function writePickingActivityMap(orderId: string, map: PickingActivityMap): void {
  if (typeof window === 'undefined' || !orderId) {
    return;
  }
  try {
    window.localStorage.setItem(`${ACTIVITY_PREFIX}${orderId}`, JSON.stringify(map));
  } catch {
    // best-effort persistence
  }
}

export function nextIncidentCode(map: PickingActivityMap): string {
  let maxNumber = 0;
  for (const events of Object.values(map)) {
    for (const event of events) {
      if (event.kind === 'INCIDENT' && event.incidentCode) {
        const match = /^INC-(\d+)$/i.exec(event.incidentCode.trim());
        if (match && match[1]) {
          const parsed = Number.parseInt(match[1], 10);
          if (Number.isFinite(parsed) && parsed > maxNumber) {
            maxNumber = parsed;
          }
        }
      }
    }
  }
  return `INC-${String(maxNumber + 1).padStart(4, '0')}`;
}

export function formatSpanishDateHeading(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'SIN FECHA';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = new Intl.DateTimeFormat('es-EC', { month: 'long' })
    .format(date)
    .toUpperCase();
  const year = date.getFullYear();
  return `${day} DE ${month} DE ${year}`;
}

export function formatTimeHHmm(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getSpanishDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'unknown';
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}
