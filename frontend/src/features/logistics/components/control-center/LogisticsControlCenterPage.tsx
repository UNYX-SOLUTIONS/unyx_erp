// frontend/src/features/logistics/components/control-center/LogisticsControlCenterPage.tsx

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CalendarPlus, Truck, Warehouse } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import { cn } from '@/lib/utils';
import { useInventoryWarehouses } from '@/features/warehouse/inventory/hooks/useInventoryData';
import { LOGISTICS_TEAMS } from '../../data/control-center.mock';
import { useControlCenterStore } from '../../stores/control-center-store';
import type {
  ControlCenterKpiCounts,
  ControlCenterView,
  CreateRoutePayload,
  DeliveryConfirmationPayload,
  Dispatch,
  IncidentReportPayload,
  ListStatusFilter,
  LogisticsProfile,
  LogisticsWarehouseOption,
  PanelTab,
  PrepareDeliveryPayload,
  RescheduleDeliveryPayload,
} from '../../types/logistics.types';
import {
  displayDispatchStatus,
  LOGISTICS_PROFILE_STORAGE_KEY,
} from '../../utils/logistics-profile';
import { ConfirmDeliverySheet } from './ConfirmDeliverySheet';
import { ControlCenterFilters } from './ControlCenterFilters';
import { ControlCenterKpis } from './ControlCenterKpis';
import { ControlCenterListView } from './ControlCenterListView';
import { ControlCenterMap } from './ControlCenterMap';
import { ControlCenterSidePanel } from './ControlCenterSidePanel';
import { CreateRouteSheet } from './CreateRouteSheet';
import { DispatchDetailSheet } from './DispatchDetailSheet';
import { PrepareDeliverySheet } from './PrepareDeliverySheet';
import { ReportIncidentSheet } from './ReportIncidentSheet';
import { RescheduleDeliverySheet } from './RescheduleDeliverySheet';

function cnProfileButton(active: boolean): string {
  return cn(
    'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors',
    active
      ? 'bg-blue-600 text-white shadow-sm'
      : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
  );
}

export function LogisticsControlCenterPage() {
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeCompanyId = useAuthStore((state) => state.company?.id ?? null);
  const { warehouses: companyWarehouses } = useInventoryWarehouses();
  const dispatches = useControlCenterStore((state) => state.dispatches);
  const routes = useControlCenterStore((state) => state.routes);
  const syncCompletedPickingOrders = useControlCenterStore(
    (state) => state.syncCompletedPickingOrders
  );
  const createRoute = useControlCenterStore((state) => state.createRoute);
  const scheduleDelivery = useControlCenterStore(
    (state) => state.scheduleDelivery
  );
  const rescheduleDelivery = useControlCenterStore(
    (state) => state.rescheduleDelivery
  );
  const confirmDelivery = useControlCenterStore(
    (state) => state.confirmDelivery
  );
  const reportDeliveryIncident = useControlCenterStore(
    (state) => state.reportDeliveryIncident
  );

  const [viewMode, setViewMode] = useState<ControlCenterView>('map');
  const [date, setDate] = useState('');
  const [warehouse, setWarehouse] = useState('all');
  const [team, setTeam] = useState('all');
  const [search, setSearch] = useState('');
  const [panelTab, setPanelTab] = useState<PanelTab>(() =>
    requestedTab === 'to-schedule' ? 'to-schedule' : 'deliveries'
  );
  const [profile, setProfile] = useState<LogisticsProfile>('warehouse');
  const hasAutoSelectedTabRef = useRef(requestedTab === 'to-schedule');
  const canSchedule = profile === 'warehouse';

  useEffect(() => {
    if (requestedTab === 'to-schedule' || requestedTab === 'deliveries') {
      setPanelTab(requestedTab);
      hasAutoSelectedTabRef.current = true;
    }
  }, [requestedTab]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(
        LOGISTICS_PROFILE_STORAGE_KEY
      );
      if (stored === 'warehouse' || stored === 'transport') {
        setProfile(stored);
      }
    } catch {
      // localStorage no disponible
    }
  }, []);

  const changeProfile = (next: LogisticsProfile) => {
    setProfile(next);
    setDetailDispatchId(null);
    try {
      window.localStorage.setItem(LOGISTICS_PROFILE_STORAGE_KEY, next);
    } catch {
      // localStorage no disponible
    }
  };

  const loadCompletedOrders = useCallback(async () => {
    try {
      const pickingOrders = await warehouseOpsApi.listPickingOrders();
      syncCompletedPickingOrders(pickingOrders, activeCompanyId);
    } catch {
      // Mantiene el estado actual en caso de error temporal de red
    }
  }, [activeCompanyId, syncCompletedPickingOrders]);

  useEffect(() => {
    if (requestedTab !== 'to-schedule' && requestedTab !== 'deliveries') {
      hasAutoSelectedTabRef.current = false;
    }
    void loadCompletedOrders();
    const handleFocus = () => void loadCompletedOrders();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadCompletedOrders();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadCompletedOrders, requestedTab]);

  useEffect(() => {
    if (hasAutoSelectedTabRef.current || dispatches.length === 0) {
      return;
    }
    const hasScheduled = dispatches.some((d) => d.status !== 'TO_SCHEDULE');
    const hasToSchedule = dispatches.some((d) => d.status === 'TO_SCHEDULE');
    if (!hasScheduled && hasToSchedule) {
      setPanelTab('to-schedule');
    }
    hasAutoSelectedTabRef.current = true;
  }, [dispatches]);

  const warehouseOptions = useMemo<LogisticsWarehouseOption[]>(() => {
    const byCode = new Map<string, LogisticsWarehouseOption>();
    for (const wh of companyWarehouses) {
      if (!wh.code) continue;
      byCode.set(wh.code, {
        code: wh.code,
        city: wh.city || wh.name,
      });
    }
    for (const dispatch of dispatches) {
      if (!dispatch.warehouseCode || byCode.has(dispatch.warehouseCode)) {
        continue;
      }
      byCode.set(dispatch.warehouseCode, {
        code: dispatch.warehouseCode,
        city: dispatch.warehouseCity || dispatch.warehouseCode,
      });
    }
    return Array.from(byCode.values());
  }, [companyWarehouses, dispatches]);
  const [listStatusFilter, setListStatusFilter] =
    useState<ListStatusFilter>('ALL');
  const [detailDispatchId, setDetailDispatchId] = useState<string | null>(null);
  const [prepareOpen, setPrepareOpen] = useState(false);
  const [createRouteOpen, setCreateRouteOpen] = useState(false);
  const [prepareInitialDispatch, setPrepareInitialDispatch] =
    useState<Dispatch | null>(null);
  const [recentlyScheduledId, setRecentlyScheduledId] = useState<string | null>(
    null
  );
  const [focusRoute, setFocusRoute] = useState<{
    routeId: string;
    nonce: number;
  } | null>(null);
  const [confirmDeliveryId, setConfirmDeliveryId] = useState<string | null>(
    null
  );
  const [reportIncidentId, setReportIncidentId] = useState<string | null>(
    null
  );
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);

  const detailDispatch = useMemo(
    () =>
      dispatches.find((dispatch) => dispatch.id === detailDispatchId) ?? null,
    [detailDispatchId, dispatches]
  );

  const confirmDeliveryTarget = useMemo(
    () =>
      dispatches.find((dispatch) => dispatch.id === confirmDeliveryId) ?? null,
    [confirmDeliveryId, dispatches]
  );

  const reportIncidentTarget = useMemo(
    () =>
      dispatches.find((dispatch) => dispatch.id === reportIncidentId) ?? null,
    [dispatches, reportIncidentId]
  );

  const rescheduleTarget = useMemo(
    () => dispatches.find((dispatch) => dispatch.id === rescheduleId) ?? null,
    [dispatches, rescheduleId]
  );

  const teamOptions = useMemo(
    () => [
      ...LOGISTICS_TEAMS.map((teamItem) => ({
        value: teamItem.id,
        label: `${teamItem.driverName} · ${teamItem.vehicleName}`,
      })),
      { value: 'unassigned', label: 'Sin asignar' },
    ],
    []
  );

  const filteredDispatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return dispatches.filter((dispatch) => {
      if (date && dispatch.date !== date) {
        return false;
      }
      if (warehouse !== 'all' && dispatch.warehouseCode !== warehouse) {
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
  }, [date, dispatches, search, team, warehouse]);

  const filteredRoutes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return routes.filter((route) => {
      if (date && route.date !== date) {
        return false;
      }
      if (warehouse !== 'all' && route.warehouseCode !== warehouse) {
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
  }, [date, routes, search, team, warehouse]);

  const scheduleCandidates = useMemo(() => {
    const base = dispatches.filter(
      (dispatch) =>
        dispatch.status === 'TO_SCHEDULE' &&
        (!date || dispatch.date === date) &&
        (warehouse === 'all' || dispatch.warehouseCode === warehouse)
    );
    if (
      prepareInitialDispatch &&
      !base.some((dispatch) => dispatch.id === prepareInitialDispatch.id)
    ) {
      const current = dispatches.find(
        (dispatch) => dispatch.id === prepareInitialDispatch.id
      );
      if (current) {
        return [current, ...base];
      }
    }
    return base;
  }, [date, dispatches, prepareInitialDispatch, warehouse]);

  const displayDispatches = useMemo(
    () =>
      filteredDispatches.map((dispatch) => ({
        ...dispatch,
        status: displayDispatchStatus(dispatch.status, profile),
      })),
    [filteredDispatches, profile]
  );

  const kpis = useMemo<ControlCenterKpiCounts>(() => {
    return displayDispatches.reduce<ControlCenterKpiCounts>(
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
  }, [displayDispatches]);

  const highlightedDispatchId =
    detailDispatchId ?? recentlyScheduledId ?? null;

  const defaultRouteDate = useMemo(
    () =>
      date ||
      dispatches.find(
        (dispatch) => dispatch.status === 'TO_SCHEDULE' && dispatch.date
      )?.date ||
      dispatches[0]?.date ||
      new Date().toISOString().slice(0, 10),
    [date, dispatches]
  );

  const openPrepareDelivery = (dispatch?: Dispatch | null) => {
    setDetailDispatchId(null);
    setFocusRoute(null);
    setRescheduleId(null);
    setPrepareInitialDispatch(dispatch ?? null);
    setPrepareOpen(true);
  };

  const handleReprogram = (dispatch: Dispatch) => {
    if (dispatch.status === 'SCHEDULED' || dispatch.status === 'IN_ROUTE') {
      setDetailDispatchId(null);
      setFocusRoute(null);
      setRescheduleId(dispatch.id);
      return;
    }
    openPrepareDelivery(dispatch);
  };

  const handleSelectDispatch = (dispatch: Dispatch) => {
    setRecentlyScheduledId(null);
    setFocusRoute(null);
    setDetailDispatchId(dispatch.id);
  };

  const handleCreateRouteSubmit = (payload: CreateRoutePayload) => {
    const route = createRoute(payload);
    if (!route) {
      toast.error('No se pudo crear la ruta.', {
        description:
          'Revisa el nombre, la bodega y el equipo seleccionados.',
      });
      return;
    }
    setCreateRouteOpen(false);
    setViewMode('map');
    setPanelTab('deliveries');
    setDate(payload.date);
    setWarehouse(payload.warehouseCode);
    setTeam('all');
    setSearch('');
    setDetailDispatchId(null);
    setRecentlyScheduledId(null);
    setFocusRoute({ routeId: route.id, nonce: Date.now() });
    toast.success('Ruta creada correctamente.', {
      description: `${route.code} · ${route.name} · ${route.driverName}.`,
      action: {
        label: 'Programar entrega',
        onClick: () => {
          openPrepareDelivery(null);
        },
      },
    });
  };

  const handlePrepareConfirm = (payload: PrepareDeliveryPayload) => {
    const isReschedule = prepareInitialDispatch?.status === 'SCHEDULED';
    const result = scheduleDelivery(payload);
    if (!result) {
      toast.error('No se pudo programar la entrega.', {
        description:
          'La orden o la ruta seleccionada ya no se encuentra disponible.',
      });
      return;
    }
    setPrepareOpen(false);
    setPrepareInitialDispatch(null);
    setPanelTab('deliveries');
    setDetailDispatchId(null);
    setRecentlyScheduledId(result.dispatch.id);
    toast.success(
      isReschedule
        ? 'Entrega reprogramada correctamente.'
        : 'Entrega programada correctamente.',
      {
        description: `${result.dispatch.code} · ${result.dispatch.clientName}.`,
        action: {
          label: 'Ver despacho',
          onClick: () => {
            setRecentlyScheduledId(null);
            setDetailDispatchId(result.dispatch.id);
          },
        },
      }
    );
  };

  const handleViewRoute = (dispatch: Dispatch) => {
    if (!dispatch.routeId) {
      toast('Sin ruta activa', {
        description: `${dispatch.code} no tiene una ruta asignada.`,
      });
      return;
    }
    setViewMode('map');
    setPanelTab('deliveries');
    setDetailDispatchId(null);
    setRecentlyScheduledId(null);
    setFocusRoute({ routeId: dispatch.routeId, nonce: Date.now() });
  };

  const handleRescheduleSubmit = (
    dispatch: Dispatch,
    payload: RescheduleDeliveryPayload
  ) => {
    const result = rescheduleDelivery(payload);
    if (!result) {
      toast.error('No se pudo reprogramar la entrega.', {
        description:
          'El despacho o la ruta seleccionada ya no se encuentra disponible.',
      });
      return;
    }
    setRescheduleId(null);
    setDetailDispatchId(null);
    setPanelTab('deliveries');
    if (result.route && payload.newDate === date) {
      setViewMode('map');
      setRecentlyScheduledId(result.dispatch.id);
      setFocusRoute({ routeId: result.route.id, nonce: Date.now() });
    } else {
      setRecentlyScheduledId(null);
      setFocusRoute(null);
    }
    toast.success('Entrega reprogramada correctamente.', {
      description: `${dispatch.code} · ${dispatch.clientName}.`,
      action: {
        label: 'Ver despacho',
        onClick: () => {
          setRecentlyScheduledId(null);
          setDetailDispatchId(dispatch.id);
        },
      },
    });
  };

  const handleConfirmDeliverySubmit = (
    dispatch: Dispatch,
    payload: DeliveryConfirmationPayload
  ) => {
    const result = confirmDelivery(dispatch.id, payload);
    if (!result) {
      toast.error('No se pudo confirmar la entrega.', {
        description: `${dispatch.code} ya no se encuentra en ruta.`,
      });
      return;
    }
    setConfirmDeliveryId(null);
    setDetailDispatchId(null);
    setRecentlyScheduledId(null);
    setPanelTab('deliveries');
    if (dispatch.routeId) {
      setViewMode('map');
      setFocusRoute({ routeId: dispatch.routeId, nonce: Date.now() });
    }
    if (result.partial) {
      toast.warning('Entrega parcial registrada', {
        description: `${dispatch.code} · ${dispatch.clientName}\n${result.deliveredUnits} unidades entregadas · ${result.missingUnits} ${
          result.missingUnits === 1 ? 'unidad con incidencia' : 'unidades con incidencia'
        }.`,
        action: {
          label: 'Ver incidencia',
          onClick: () => {
            setDetailDispatchId(dispatch.id);
          },
        },
      });
      return;
    }
    toast.success('Entrega registrada correctamente', {
      description: `${dispatch.code} · ${dispatch.clientName}\n${result.deliveredUnits} de ${result.totalUnits} unidades entregadas.`,
      action: {
        label: 'Ver comprobante de entrega',
        onClick: () => {
          setDetailDispatchId(dispatch.id);
        },
      },
    });
  };

  const handleReportIncidentSubmit = (
    dispatch: Dispatch,
    payload: IncidentReportPayload
  ) => {
    const result = reportDeliveryIncident(dispatch.id, payload);
    if (!result) {
      toast.error('No se pudo registrar la incidencia.', {
        description: `${dispatch.code} ya no se encuentra en ruta.`,
      });
      return;
    }
    setReportIncidentId(null);
    setDetailDispatchId(null);
    setRecentlyScheduledId(null);
    setPanelTab('deliveries');
    if (dispatch.routeId) {
      setViewMode('map');
      setFocusRoute({ routeId: dispatch.routeId, nonce: Date.now() });
    }
    toast.success('Incidencia registrada correctamente', {
      description: `${dispatch.code} · ${dispatch.clientName}\n${
        payload.motive
      } · ${result.affectedUnits} ${
        result.affectedUnits === 1 ? 'unidad afectada' : 'unidades afectadas'
      }.`,
      action: {
        label: 'Ver incidencia',
        onClick: () => {
          setDetailDispatchId(dispatch.id);
        },
      },
    });
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-gray-400 dark:text-slate-500">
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
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Centro de control logístico
          </h1>
          <p className="mt-1 text-base text-gray-500 dark:text-slate-400">
            Planifica, monitorea y controla los despachos y entregas en
            tiempo real.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => changeProfile('warehouse')}
              className={cnProfileButton(profile === 'warehouse')}
            >
              <Warehouse className="h-4 w-4" />
              Jefe de bodega
            </button>
            <button
              type="button"
              onClick={() => changeProfile('transport')}
              className={cnProfileButton(profile === 'transport')}
            >
              <Truck className="h-4 w-4" />
              Transporte
            </button>
          </div>
          {canSchedule && (
            <Button
              size="sm"
              onClick={() => openPrepareDelivery(null)}
              className="h-10 gap-2 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <CalendarPlus className="h-4 w-4" />
              Programar entrega
            </Button>
          )}
        </div>
      </div>

      <ControlCenterKpis counts={kpis} />

      <ControlCenterFilters
        date={date}
        onDateChange={setDate}
        warehouses={warehouseOptions}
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
        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)]">
          <div className="order-2 h-[420px] min-h-0 sm:h-[480px] lg:order-1 lg:h-[calc(100vh-320px)] lg:min-h-[560px] lg:max-h-[820px]">
            <ControlCenterSidePanel
              panelTab={panelTab}
              onPanelTabChange={setPanelTab}
              dispatches={displayDispatches}
              routes={filteredRoutes}
              selectedDispatchId={highlightedDispatchId}
              focusRoute={focusRoute}
              onSelectDispatch={handleSelectDispatch}
              onScheduleDispatch={(dispatch) => openPrepareDelivery(dispatch)}
              onCreateRoute={() => setCreateRouteOpen(true)}
              canSchedule={canSchedule}
            />
          </div>
          <div className="order-1 h-[320px] min-h-0 sm:h-[400px] lg:order-2 lg:h-[calc(100vh-320px)] lg:min-h-[560px] lg:max-h-[820px]">
            <ControlCenterMap
              dispatches={displayDispatches}
              routes={filteredRoutes}
              activeTab={panelTab}
              selectedDispatchId={highlightedDispatchId}
              focusRoute={focusRoute}
              onSelectDispatch={handleSelectDispatch}
            />
          </div>
        </div>
      ) : (
        <ControlCenterListView
          dispatches={displayDispatches}
          statusFilter={listStatusFilter}
          onStatusFilterChange={setListStatusFilter}
          onSelectDispatch={handleSelectDispatch}
          onScheduleDispatch={(dispatch) => openPrepareDelivery(dispatch)}
          canSchedule={canSchedule}
        />
      )}

      <DispatchDetailSheet
        dispatch={detailDispatch}
        profile={profile}
        open={Boolean(detailDispatch)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailDispatchId(null);
          }
        }}
        onReprogram={handleReprogram}
        onViewRoute={handleViewRoute}
        onConfirmDelivery={(dispatch) => {
          setDetailDispatchId(null);
          setConfirmDeliveryId(dispatch.id);
        }}
        onReportIncident={(dispatch) => {
          setDetailDispatchId(null);
          setReportIncidentId(dispatch.id);
        }}
      />

      <ConfirmDeliverySheet
        dispatch={confirmDeliveryTarget}
        open={Boolean(confirmDeliveryTarget)}
        onOpenChange={(next) => {
          if (!next) {
            setConfirmDeliveryId(null);
          }
        }}
        onBackToDetail={(dispatch) => {
          setConfirmDeliveryId(null);
          setDetailDispatchId(dispatch.id);
        }}
        onConfirm={handleConfirmDeliverySubmit}
      />

      <ReportIncidentSheet
        dispatch={reportIncidentTarget}
        open={Boolean(reportIncidentTarget)}
        onOpenChange={(next) => {
          if (!next) {
            setReportIncidentId(null);
          }
        }}
        onBackToDetail={(dispatch) => {
          setReportIncidentId(null);
          setDetailDispatchId(dispatch.id);
        }}
        onConfirm={handleReportIncidentSubmit}
      />

      <RescheduleDeliverySheet
        dispatch={rescheduleTarget}
        open={Boolean(rescheduleTarget)}
        onOpenChange={(next) => {
          if (!next) {
            setRescheduleId(null);
          }
        }}
        routes={routes}
        teamOptions={teamOptions}
        onBackToDetail={(dispatch) => {
          setRescheduleId(null);
          setDetailDispatchId(dispatch.id);
        }}
        onConfirm={handleRescheduleSubmit}
      />

      <CreateRouteSheet
        open={createRouteOpen}
        onOpenChange={setCreateRouteOpen}
        warehouses={warehouseOptions}
        teamOptions={teamOptions}
        defaultDate={defaultRouteDate}
        defaultWarehouseCode={
          warehouse !== 'all' ? warehouse : undefined
        }
        defaultTeamId={
          team !== 'all' && team !== 'unassigned' ? team : undefined
        }
        onCreate={handleCreateRouteSubmit}
      />

      <PrepareDeliverySheet
        open={prepareOpen}
        onOpenChange={(next) => {
          setPrepareOpen(next);
          if (!next) {
            setPrepareInitialDispatch(null);
          }
        }}
        initialDispatch={prepareInitialDispatch}
        candidates={scheduleCandidates}
        warehouses={warehouseOptions}
        teamOptions={teamOptions}
        routes={routes}
        defaultDate={date || new Date().toISOString().slice(0, 10)}
        onConfirm={handlePrepareConfirm}
      />
    </div>
  );
}
