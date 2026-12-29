// frontend/src/features/logistics/components/control-center/ControlCenterFilters.tsx

'use client';

import {
  CalendarDays,
  List,
  Map,
  Search,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  ControlCenterView,
  LogisticsWarehouseOption,
} from '../../types/logistics.types';
import { formatShortDate } from '../../utils/logistics-format';

interface Props {
  date: string;
  onDateChange: (value: string) => void;
  warehouses: LogisticsWarehouseOption[];
  warehouse: string;
  onWarehouseChange: (value: string) => void;
  teamOptions: Array<{ value: string; label: string }>;
  team: string;
  onTeamChange: (value: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  viewMode: ControlCenterView;
  onViewModeChange: (value: ControlCenterView) => void;
}

export function ControlCenterFilters({
  date,
  onDateChange,
  warehouses,
  warehouse,
  onWarehouseChange,
  teamOptions,
  team,
  onTeamChange,
  search,
  onSearchChange,
  viewMode,
  onViewModeChange,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="inline-flex h-9 items-center gap-1 rounded-md border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
        <label className="relative inline-flex cursor-pointer items-center gap-2">
          <CalendarDays className="h-3.5 w-3.5 text-gray-400" />
          <span>{date ? formatShortDate(date) : 'Todas las fechas'}</span>
          <input
            type="date"
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Fecha del centro de control"
          />
        </label>
        {date && (
          <button
            type="button"
            onClick={() => onDateChange('')}
            aria-label="Limpiar fecha"
            className="ml-1 rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="relative">
        <Store className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
        <select
          value={warehouse}
          onChange={(event) => onWarehouseChange(event.target.value)}
          className="h-9 min-w-[170px] appearance-none rounded-md border border-gray-200 bg-white pl-8 pr-7 text-xs font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="all">Todas las bodegas</option>
          {warehouses.map((item) => (
            <option key={item.code} value={item.code}>
              {item.city} — {item.code}
            </option>
          ))}
        </select>
      </div>

      <div className="relative">
        <Truck className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
        <select
          value={team}
          onChange={(event) => onTeamChange(event.target.value)}
          className="h-9 min-w-[190px] appearance-none rounded-md border border-gray-200 bg-white pl-8 pr-7 text-xs font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="all">Todos los equipos</option>
          {teamOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="relative min-w-[240px] flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Buscar por cliente, PED, OP u OD..."
          className="h-9 w-full rounded-md border border-gray-200 bg-white pl-8 pr-8 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpiar búsqueda"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="inline-flex rounded-md border border-gray-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => onViewModeChange('map')}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors',
            viewMode === 'map'
              ? 'bg-blue-600 text-white'
              : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
          )}
        >
          <Map className="h-3.5 w-3.5" />
          Mapa
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange('list')}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors',
            viewMode === 'list'
              ? 'bg-blue-600 text-white'
              : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
          )}
        >
          <List className="h-3.5 w-3.5" />
          Lista
        </button>
      </div>
    </div>
  );
}
