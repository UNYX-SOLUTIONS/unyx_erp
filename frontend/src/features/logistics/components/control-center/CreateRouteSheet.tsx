'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, MapPin, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type {
  CreateRoutePayload,
  LogisticsWarehouseOption,
} from '../../types/logistics.types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: LogisticsWarehouseOption[];
  teamOptions: Array<{ value: string; label: string }>;
  defaultDate: string;
  defaultWarehouseCode?: string;
  defaultTeamId?: string;
  onCreate: (payload: CreateRoutePayload) => void;
}

const fieldClass =
  'h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

const labelClass =
  'mb-1.5 block text-sm font-medium text-gray-700 dark:text-slate-200';

export function CreateRouteSheet({
  open,
  onOpenChange,
  warehouses,
  teamOptions,
  defaultDate,
  defaultWarehouseCode,
  defaultTeamId,
  onCreate,
}: Props) {
  const selectableTeams = useMemo(
    () => teamOptions.filter((team) => team.value !== 'unassigned'),
    [teamOptions]
  );
  const [name, setName] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [warehouseCode, setWarehouseCode] = useState(
    defaultWarehouseCode || warehouses[0]?.code || ''
  );
  const [teamId, setTeamId] = useState(
    defaultTeamId || selectableTeams[0]?.value || ''
  );
  const [startTime, setStartTime] = useState('08:00');

  useEffect(() => {
    if (!open) {
      return;
    }
    setName('');
    setDate(defaultDate || new Date().toISOString().slice(0, 10));
    setWarehouseCode(
      defaultWarehouseCode &&
        warehouses.some((warehouse) => warehouse.code === defaultWarehouseCode)
        ? defaultWarehouseCode
        : warehouses[0]?.code ?? ''
    );
    setTeamId(
      defaultTeamId &&
        selectableTeams.some((team) => team.value === defaultTeamId)
        ? defaultTeamId
        : selectableTeams[0]?.value ?? ''
    );
    setStartTime('08:00');
  }, [
    defaultDate,
    defaultTeamId,
    defaultWarehouseCode,
    open,
    selectableTeams,
    warehouses,
  ]);

  const canSubmit = Boolean(
    name.trim() &&
      date &&
      warehouseCode &&
      teamId &&
      startTime
  );

  const handleSubmit = () => {
    if (!canSubmit) {
      return;
    }
    onCreate({
      name: name.trim(),
      date,
      warehouseCode,
      teamId,
      startTime,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
              <MapPin className="h-5 w-5" />
            </span>
            <div>
              <SheetTitle className="text-xl">Crear ruta</SheetTitle>
              <SheetDescription className="text-sm">
                Configura una nueva ruta de entrega para asignarle despachos
                al programarlos.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div>
            <label htmlFor="route-name" className={labelClass}>
              Nombre de la ruta
              <span className="ml-0.5 text-red-500">*</span>
            </label>
            <Input
              id="route-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Ruta Centro — Urdesa"
              className="h-10 text-sm"
              maxLength={80}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="route-warehouse" className={labelClass}>
                Bodega de origen
                <span className="ml-0.5 text-red-500">*</span>
              </label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <select
                  id="route-warehouse"
                  value={warehouseCode}
                  onChange={(event) => setWarehouseCode(event.target.value)}
                  className={`${fieldClass} pl-9`}
                >
                  <option value="">Selecciona una bodega...</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.code} value={warehouse.code}>
                      {warehouse.city} — {warehouse.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="route-date" className={labelClass}>
                Fecha de entrega
                <span className="ml-0.5 text-red-500">*</span>
              </label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  id="route-date"
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className={`${fieldClass} pl-9`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="route-team" className={labelClass}>
                Equipo de entrega
                <span className="ml-0.5 text-red-500">*</span>
              </label>
              <div className="relative">
                <Truck className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <select
                  id="route-team"
                  value={teamId}
                  onChange={(event) => setTeamId(event.target.value)}
                  className={`${fieldClass} pl-9`}
                >
                  <option value="">Selecciona un equipo...</option>
                  {selectableTeams.map((team) => (
                    <option key={team.value} value={team.value}>
                      {team.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="route-start-time" className={labelClass}>
                Hora de inicio
                <span className="ml-0.5 text-red-500">*</span>
              </label>
              <div className="relative">
                <Clock className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  id="route-start-time"
                  type="time"
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                  className={`${fieldClass} pl-9`}
                />
              </div>
            </div>
          </div>

          <p className="rounded-lg border border-gray-200 bg-gray-50/70 px-4 py-3 text-sm text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
            La ruta se generará con código automático y quedará disponible en
            <span className="font-medium text-gray-800 dark:text-slate-200">
              {' '}
              Programar entrega
            </span>{' '}
            para la fecha y el equipo seleccionados. Las entregas que
            programes en esa ruta se agregarán como paradas en el orden en que
            las asignes.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-4 dark:border-slate-800">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-10 text-sm"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="h-10 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
          >
            Crear ruta
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
