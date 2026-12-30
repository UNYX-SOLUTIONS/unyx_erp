// frontend/src/features/logistics/utils/map-markers.ts

import {
  AlertTriangle,
  Check,
  Clock,
  Package,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import type { Dispatch } from '../types/logistics.types';

export interface MapMarkerSpec {
  className: string;
  icon?: LucideIcon;
  label?: string;
}

export function getDispatchMarkerSpec(dispatch: Dispatch): MapMarkerSpec {
  switch (dispatch.status) {
    case 'DELIVERED':
      return { className: 'bg-emerald-500', icon: Check };
    case 'IN_ROUTE':
      if (dispatch.delayMinutes) {
        return { className: 'bg-amber-500', icon: Clock };
      }
      return {
        className: 'bg-blue-600',
        ...(dispatch.mapLabel ? { label: dispatch.mapLabel } : { icon: Truck }),
      };
    case 'SCHEDULED':
      return {
        className: 'bg-blue-600',
        ...(dispatch.mapLabel ? { label: dispatch.mapLabel } : { icon: Clock }),
      };
    case 'INCIDENT':
      return { className: 'bg-red-600', icon: AlertTriangle };
    case 'TO_PICK':
      return { className: 'bg-yellow-400', icon: Clock };
    case 'HANDED_OVER':
      return { className: 'bg-teal-500', icon: Check };
    case 'TO_SCHEDULE':
    default:
      return { className: 'bg-slate-600', icon: Package };
  }
}

export const MAP_LEGEND = [
  { label: 'Entregado', className: 'bg-emerald-500' },
  { label: 'En ruta / Programado', className: 'bg-blue-600' },
  { label: 'Atraso', className: 'bg-amber-500' },
  { label: 'Incidencia', className: 'bg-red-600' },
  { label: 'Por programar', className: 'bg-slate-600' },
  { label: 'Por recoger', className: 'bg-yellow-400' },
];

export const BODEGA_COORDINATES: [number, number] = [-79.93, -2.225];
