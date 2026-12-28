// frontend/src/features/logistics/components/control-center/LogisticsControlCenterPage.tsx

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  LOGISTICS_DATE,
  LOGISTICS_WAREHOUSES,
  MOCK_DISPATCHES,
  MOCK_ROUTES,
} from '../../data/control-center.mock';
import type {
  ControlCenterKpiCounts,
  ControlCenterView,
  Dispatch,
  ListStatusFilter,
  PanelTab,
} from '../../types/logistics.types';
import { ControlCenterFilters } from './ControlCenterFilters';
import { ControlCenterKpis } from './ControlCenterKpis';
import { ControlCenterListView } from './ControlCenterListView';
import { ControlCenterMap } from './ControlCenterMap';
import { ControlCenterSidePanel } from './ControlCenterSidePanel';
import { DispatchDetailSheet } from './DispatchDetailSheet';

export function LogisticsControlCenterPage() {
  const [viewMode, setViewMode] = useState<ControlCenterView>('map');
  const [date, setDate] = useState(LOGISTICS_DATE);
  const [warehouse, setWarehouse] = useState(LOGISTICS_WAREHOUSES[0].code);
  const [team, setTeam] = useState('all');
  const [search, setSearch] = useState('');
  const [panelTab, setPanelTab] = useState<PanelTab>('deliveries');
  const [listStatusFilter, setListStatusFilter] =
    useState<ListStatusFilter>('ALL');
  const [detailDispatch, setDetailDispatch] = useState<Dispatch | null>(null);

  const teamOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const dispatch of MOCK_DISPATCHES) {
      if (dispatch.teamId && dispatch.teamName && dispatch.vehicleName) {
        seen.set(
          dispatch.teamId,
          `${dispatch.teamName} · ${dispatch.vehicleName}`
        );
      }
    }
    for (const route of MOCK_ROUTES) {
      if (!seen.has(route.teamId)) {
        seen.set(
          route.teamId,
          `${route.driverName} · ${route.vehicleName}`
        );
      }
    }
    return [
      ...Array.from(seen.entries()).map(([value, label]) => ({
        value,
        label,
      })),
      { value: 'unassigned', label: 'Sin asignar' },
    ];
  }, []);

  const filteredDispatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return MOCK_DISPATCHES.filter((dispatch) => {
      if (dispatch.date !== date) {
        return false;
      }
      if (dispatch.warehouseCode !== warehouse) {
        return false;
      }
      if (team === 'unassigned' && dispatch.teamId) {
        return false;
      }
      if (team !== 'all' && team !== 'unassigned' && dispatch.teamId !== team) {
        return false;
      }
      if (query) {
        const haystack = [
          dispatch.clientName,
          dispatch.code,
          dispatch.orderNumber,
          dispatch.orderCode,
          dispatch.zone,
          dispatch.teamName ?? '',
          dispatch.vehicleName ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [date, search, team, warehouse]);

  const filteredRoutes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return MOCK_ROUTES.filter((route) => {
      if (route.date !== date || route.warehouseCode !== warehouse) {
        return false;
      }
      if (team === 'unassigned') {
        return false;
      }
      if (team !== 'all' && route.teamId !== team) {
        return false;
      }
      if (query) {
        const haystack = [
          route.code,
          route.name,
          route.driverName,
          route.vehicleName,
          route.nextClient,
          route.nextZone,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [date, search, team, warehouse]);

  const kpis = useMemo<ControlCenterKpiCounts>(() => {
    return filteredDispatches.reduce<ControlCenterKpiCounts>(
      (counts, dispatch) => {
        if (dispatch.status === 'TO_SCHEDULE') counts.toSchedule += 1;
        if (dispatch.status === 'SCHEDULED') counts.scheduled += 1;
        if (dispatch.status === 'TO_PICK') counts.toPick += 1;
        if (dispatch.status === 'IN_ROUTE') counts.inRoute += 1;
        if (dispatch.delayMinutes && dispatch.delayMinutes > 0) {
          counts.delayed += 1;
        }
        if (dispatch.status === 'DELIVERED') counts.delivered += 1;
        if (dispatch.status === 'INCIDENT') counts.incident += 1;
        return counts;
      },
      {
        toSchedule: 0,
        scheduled: 0,
        toPick: 0,
        inRoute: 0,
        delayed: 0,
        delivered: 0,
        incident: 0,
      }
    );
  }, [filteredDispatches]);

  const handleScheduleDelivery = () => {
    setViewMode('map');
    setPanelTab('to-schedule');
    toast('Programar entrega', {
      description:
        'Selecciona una orden por programar para asignar fecha, horario y equipo.',
    });
  };

  const handleSelectDispatch = (dispatch: Dispatch) => {
    setDetailDispatch(dispatch);
  };

  const handleViewRoute = (dispatch: Dispatch) => {
    if (!dispatch.routeId) {
      toast('Sin ruta activa', {
        description: `${dispatch.code} no tiene una ruta asignada.`,
      });
      return;
    }
    const route = MOCK_ROUTES.find((item) => item.id === dispatch.routeId);
    toast('Ruta activa', {
      description: route
        ? `${route.code} · ${route.name} · ${route.driverName} · ${route.vehicleName}`
        : `${dispatch.routeId}`,
    });
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
        <Link href="/" className="hover:text-gray-600 dark:hover:text-slate-300">
          Inicio
        </Link>
        <span>›</span>
        <span>Logística</span>
        <span>›</span>
        <span className="font-medium text-gray-600 dark:text-slate-300">
          Centro de control
        </span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Centro de control logístico
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Planifica y monitorea los despachos y entregas.
          </p>
        </div>
        <Button
          size="sm"
          onClick={handleScheduleDelivery}
          className="h-9 gap-1.5 bg-blue-600 px-4 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
        >
          <CalendarPlus className="h-3.5 w-3.5" />
          Programar entrega
        </Button>
      </div>

      <ControlCenterKpis counts={kpis} />

      <ControlCenterFilters
        date={date}
        onDateChange={setDate}
        warehouses={LOGISTICS_WAREHOUSES}
        warehouse={warehouse}
        onWarehouseChange={setWarehouse}
        teamOptions={teamOptions}
        team={team}
        onTeamChange={setTeam}
        search={search}
        onSearchChange={setSearch}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {viewMode === 'map' ? (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="h-[calc(100vh-310px)] min-h-[560px] max-h-[760px]">
            <ControlCenterSidePanel
              panelTab={panelTab}
              onPanelTabChange={setPanelTab}
              dispatches={filteredDispatches}
              routes={filteredRoutes}
              selectedDispatchId={detailDispatch?.id ?? null}
              onSelectDispatch={handleSelectDispatch}
              onScheduleDispatch={(dispatch) => {
                setDetailDispatch(dispatch);
                toast('Programar entrega', {
                  description: `${dispatch.code} · ${dispatch.clientName}`,
                });
              }}
              onCreateRoute={() =>
                toast('Crear ruta', {
                  description:
                    'El asistente de creación de rutas se implementará en la siguiente fase.',
                })
              }
              onViewRoute={(route) =>
                toast('Ruta del día', {
                  description: `${route.code} · ${route.name} · ${route.driverName} · ${route.vehicleName}`,
                })
              }
            />
          </div>
          <div className="h-[calc(100vh-310px)] min-h-[560px] max-h-[760px]">
            <ControlCenterMap
              dispatches={filteredDispatches}
              routes={filteredRoutes}
              activeTab={panelTab}
              selectedDispatchId={detailDispatch?.id ?? null}
              onSelectDispatch={handleSelectDispatch}
            />
          </div>
        </div>
      ) : (
        <ControlCenterListView
          dispatches={filteredDispatches}
          statusFilter={listStatusFilter}
          onStatusFilterChange={setListStatusFilter}
          onSelectDispatch={handleSelectDispatch}
        />
      )}

      <DispatchDetailSheet
        dispatch={detailDispatch}
        open={Boolean(detailDispatch)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailDispatch(null);
          }
        }}
        onViewFull={(dispatch) =>
          toast('Detalle completo', {
            description: `Se abrirá el detalle completo de ${dispatch.code}.`,
          })
        }
        onViewRoute={handleViewRoute}
      />
    </div>
  );
}
