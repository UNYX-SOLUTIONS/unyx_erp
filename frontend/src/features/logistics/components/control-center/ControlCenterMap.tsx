// frontend/src/features/logistics/components/control-center/ControlCenterMap.tsx

'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  LocateFixed,
  Minus,
  Package,
  Plus,
  Store,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  Dispatch,
  LogisticsRoute,
  PanelTab,
} from '../../types/logistics.types';

interface Props {
  dispatches: Dispatch[];
  routes: LogisticsRoute[];
  activeTab: PanelTab;
  selectedDispatchId?: string | null;
  onSelectDispatch: (dispatch: Dispatch) => void;
}

const LEGEND = [
  { label: 'Entregado', className: 'bg-emerald-500' },
  { label: 'En ruta / Programado', className: 'bg-blue-600' },
  { label: 'Atraso', className: 'bg-amber-500' },
  { label: 'Incidencia', className: 'bg-red-600' },
  { label: 'Por programar', className: 'bg-slate-600' },
  { label: 'Por recoger', className: 'bg-yellow-400' },
];

interface MarkerSpec {
  className: string;
  icon?: LucideIcon;
  label?: string;
}

function markerSpec(dispatch: Dispatch): MarkerSpec {
  switch (dispatch.status) {
    case 'DELIVERED':
      return { className: 'bg-emerald-500', icon: Check };
    case 'IN_ROUTE':
      if (dispatch.delayMinutes) {
        return { className: 'bg-amber-500', icon: Clock };
      }
      return {
        className: 'bg-blue-600',
        ...(dispatch.mapLabel
          ? { label: dispatch.mapLabel }
          : { icon: Truck }),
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
    case 'TO_SCHEDULE':
    default:
      return { className: 'bg-slate-600', icon: Package };
  }
}

export function ControlCenterMap({
  dispatches,
  routes,
  activeTab,
  selectedDispatchId,
  onSelectDispatch,
}: Props) {
  const [zoom, setZoom] = useState(1);

  return (
    <div className="relative h-full min-h-[560px] overflow-hidden rounded-lg border border-gray-200 bg-[#f8fafc] dark:border-slate-700">
      <div
        className="absolute inset-0 origin-center transition-transform duration-200"
        style={{ transform: `scale(${zoom})` }}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect width="100" height="100" fill="#f8fafc" />

          <g fill="#eef2f7">
            <rect x="2" y="2" width="17" height="17" />
            <rect x="23" y="2" width="15" height="16" />
            <rect x="42" y="2" width="22" height="17" />
            <rect x="70" y="2" width="10" height="15" />
            <rect x="3" y="23" width="15" height="15" />
            <rect x="22" y="23" width="17" height="13" />
            <rect x="44" y="23" width="18" height="13" />
            <rect x="66" y="23" width="11" height="16" />
            <rect x="2" y="44" width="17" height="21" />
            <rect x="23" y="41" width="15" height="16" />
            <rect x="42" y="42" width="19" height="14" />
            <rect x="65" y="43" width="13" height="17" />
            <rect x="3" y="70" width="14" height="18" />
            <rect x="23" y="65" width="16" height="15" />
            <rect x="44" y="62" width="19" height="14" />
            <rect x="66" y="65" width="11" height="18" />
            <rect x="24" y="85" width="18" height="11" />
            <rect x="47" y="80" width="15" height="14" />
          </g>

          <path
            d="M 34 6 C 41 2 52 3 58 8 C 62 12 60 18 53 21 C 47 24 39 23 35 19 C 32 15 32 9 34 6 Z"
            fill="#dcefd9"
            opacity="0.9"
          />

          <path
            d="M 81 0 H 100 V 100 H 73 C 80 84 85 68 85 52 C 85 34 83 16 81 0 Z"
            fill="#dbeafe"
          />
          <path
            d="M 86 0 H 100 V 100 H 82 C 88 82 91 65 91 50 C 91 33 89 16 86 0 Z"
            fill="#bfdbfe"
            opacity="0.4"
          />

          <path
            d="M 8 8 L 38 58 L 56 86"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="0.7"
            strokeDasharray="1.2 1.2"
          />
          <path
            d="M 14 32 L 26 44"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="0.6"
            strokeDasharray="1 1"
          />

          {routes.map((route) => {
            const outdated = Boolean(route.locationOutdatedAgo);
            return (
              <g key={route.id}>
                <path
                  d={route.mapPath}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={route.mapPath}
                  fill="none"
                  stroke={outdated ? '#64748b' : '#2563eb'}
                  strokeWidth="2.4"
                  strokeDasharray={outdated ? '5 5' : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>

        <span className="pointer-events-none absolute left-[5%] top-[34%] text-[10px] font-medium text-gray-500">
          Los Ceibos
        </span>
        <span className="pointer-events-none absolute left-[34%] top-[38%] text-[10px] font-medium text-gray-500">
          Urdesa
        </span>
        <span className="pointer-events-none absolute left-[62%] top-[90%] whitespace-nowrap text-[10px] font-medium text-gray-500">
          Guayaquil Centro / Sur
        </span>
        <span
          className="pointer-events-none absolute left-[89%] top-[55%] whitespace-nowrap text-[10px] font-medium text-blue-400"
          style={{ transform: 'translate(-50%, -50%) rotate(90deg)' }}
        >
          Río Guayas
        </span>

        <div
          className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: '50%', top: '84%' }}
        >
          <div className="flex flex-col items-center">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white shadow-lg ring-2 ring-white">
              <Store className="h-4 w-4" />
            </span>
            <span className="mt-1 rounded bg-slate-900 px-1.5 py-0.5 text-[8px] font-semibold text-white shadow">
              Bodega GYE
            </span>
          </div>
        </div>

        {routes.map((route) => {
          const outdated = Boolean(route.locationOutdatedAgo);
          return (
            <div
              key={route.id}
              className="absolute z-[6] -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${route.labelPosition.x}%`,
                top: `${route.labelPosition.y}%`,
              }}
            >
              <span
                className={cn(
                  'inline-flex items-center gap-1 whitespace-nowrap rounded-md border bg-white px-2 py-1 text-[9px] font-semibold shadow-sm',
                  outdated
                    ? 'border-amber-300 text-amber-700'
                    : 'border-gray-200 text-gray-700'
                )}
              >
                <Truck
                  className={cn(
                    'h-3 w-3',
                    outdated ? 'text-amber-600' : 'text-blue-600'
                  )}
                />
                {route.vehicleName}
              </span>
            </div>
          );
        })}

        {activeTab === 'to-schedule' &&
          dispatches
            .filter((dispatch) => dispatch.status === 'TO_SCHEDULE')
            .map((dispatch) => (
              <div
                key={`${dispatch.id}-label`}
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+14px)] whitespace-nowrap rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-[8px] font-medium text-gray-700 shadow-sm"
                style={{
                  left: `${dispatch.mapPosition.x}%`,
                  top: `${dispatch.mapPosition.y}%`,
                }}
              >
                {dispatch.clientName} · {dispatch.zone}
              </div>
            ))}

        {dispatches.map((dispatch) => {
          const spec = markerSpec(dispatch);
          const Icon = spec.icon;
          const selected = selectedDispatchId === dispatch.id;
          return (
            <button
              key={dispatch.id}
              type="button"
              onClick={() => onSelectDispatch(dispatch)}
              aria-label={`${dispatch.clientName} · ${dispatch.code}`}
              className={cn(
                'absolute z-10 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white shadow-md transition-transform hover:scale-110',
                spec.className,
                selected && 'ring-2 ring-blue-300 ring-offset-1'
              )}
              style={{
                left: `${dispatch.mapPosition.x}%`,
                top: `${dispatch.mapPosition.y}%`,
              }}
            >
              {spec.label ? (
                <span className="text-[10px] font-bold leading-none text-white">
                  {spec.label}
                </span>
              ) : Icon ? (
                <Icon className="h-3 w-3 text-white" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="absolute right-3 top-3 z-30 flex flex-col overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setZoom((value) => Math.min(1.75, value + 0.25))}
          aria-label="Acercar mapa"
          className="flex h-8 w-8 items-center justify-center border-b border-gray-200 text-gray-600 hover:bg-gray-50"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((value) => Math.max(1, value - 0.25))}
          aria-label="Alejar mapa"
          className="flex h-8 w-8 items-center justify-center border-b border-gray-200 text-gray-600 hover:bg-gray-50"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          aria-label="Centrar mapa"
          className="flex h-8 w-8 items-center justify-center text-gray-600 hover:bg-gray-50"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
      </div>

      <div className="absolute bottom-3 left-1/2 z-30 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-md border border-gray-200 bg-white/95 px-3 py-2 text-[8px] font-medium text-gray-600 shadow-sm backdrop-blur">
        {LEGEND.map((item) => (
          <span
            key={item.label}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', item.className)} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
