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
    <div className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="inline-flex h-10 w-full items-center justify-between gap-1 rounded-md border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:w-auto sm:justify-start">
        <label className="relative inline-flex flex-1 cursor-pointer items-center gap-2 sm:flex-none">
          <CalendarDays className="h-4 w-4 text-gray-400" />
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
            className="ml-1 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="relative w-full sm:w-auto">
        <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <select
          value={warehouse}
          onChange={(event) => onWarehouseChange(event.target.value)}
          aria-label="Bodega"
          className="h-10 w-full appearance-none rounded-md border border-gray-200 bg-white pl-9 pr-8 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:min-w-[170px]"
        >
          <option value="all">Todas las bodegas</option>
          {warehouses.map((item) => (
            <option key={item.code} value={item.code}>
              {item.city} — {item.code}
            </option>
          ))}
        </select>
      </div>

      <div className="relative w-full sm:w-auto">
        <Truck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <select
          value={team}
          onChange={(event) => onTeamChange(event.target.value)}
          aria-label="Equipo de entrega"
          className="h-10 w-full appearance-none rounded-md border border-gray-200 bg-white pl-9 pr-8 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:min-w-[190px]"
        >
          <option value="all">Todos los equipos</option>
          {teamOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Buscar por cliente, PED, OP u OD..."
          className="h-10 w-full rounded-md border border-gray-200 bg-white pl-9 pr-9 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpiar búsqueda"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="inline-flex w-full rounded-md border border-gray-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900 sm:ml-auto sm:w-auto">
        <button
          type="button"
          onClick={() => onViewModeChange('map')}
          className={cn(
            'inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium transition-colors sm:flex-none',
            viewMode === 'map'
              ? 'bg-blue-600 text-white'
              : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
          )}
        >
          <Map className="h-4 w-4" />
          Mapa
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange('list')}
          className={cn(
            'inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium transition-colors sm:flex-none',
            viewMode === 'list'
              ? 'bg-blue-600 text-white'
              : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
          )}
        >
          <List className="h-4 w-4" />
          Lista
        </button>
      </div>
    </div>
  );
}
