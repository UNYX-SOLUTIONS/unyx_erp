'use client';

import { useMemo, useState, type ComponentType } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  Download,
  Eye,
  MoreVertical,
  Search,
  Truck,
  Warehouse,
} from 'lucide-react';
import { toast } from 'sonner';
import { DataTablePagination } from '@/components/data-table/DataTablePagination';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useIncidentStore } from '../../stores/incident-store';
import type {
  Incident,
  IncidentAction,
  IncidentKpiCounts,
  IncidentStatusFilter,
} from '../../types/incidents.types';
import {
  computeIncidentTotals,
  getTodayDateString,
  INCIDENT_PERIODS,
  INCIDENT_STATUS_META,
  INCIDENT_STATUS_TABS,
  INCIDENT_WAREHOUSES,
  isIncidentInPeriod,
} from '../../utils/incidents';
import { formatNumericDate } from '../../utils/logistics-format';
import { IncidentDetailSheet } from './IncidentDetailSheet';
import { IncidentManageSheet } from './IncidentManageSheet';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import { IncidentTrackingSheet } from './IncidentTrackingSheet';

function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text.trimStart())) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

interface FilterDropdownProps {
  icon: ComponentType<{ className?: string }>;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  ariaLabel: string;
  className?: string;
}

function FilterDropdown({
  icon: Icon,
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: FilterDropdownProps) {
  return (
    <div className={cn('relative inline-flex items-center', className)}>
      <Icon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={ariaLabel}
        className="h-9 w-full appearance-none rounded-md border border-gray-200 bg-white pl-8 pr-8 text-sm text-gray-700 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
    </div>
  );
}

export function IncidentsPageContent() {
  const incidents = useIncidentStore((state) => state.incidents);
  const createResolutionPlan = useIncidentStore(
    (state) => state.createResolutionPlan
  );
  const executeAction = useIncidentStore((state) => state.executeAction);
  const completeAllActions = useIncidentStore(
    (state) => state.completeAllActions
  );
  const resolveIncident = useIncidentStore((state) => state.resolveIncident);
  const today = useMemo(() => getTodayDateString(), []);

  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [teamFilter, setTeamFilter] = useState('all');
  const [motiveFilter, setMotiveFilter] = useState('all');
  const [period, setPeriod] = useState('month');
  const [statusFilter, setStatusFilter] =
    useState<IncidentStatusFilter>('ALL');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [manageId, setManageId] = useState<string | null>(null);
  const [trackingId, setTrackingId] = useState<string | null>(null);

  const detailIncident = useMemo(
    () => incidents.find((incident) => incident.id === detailId) ?? null,
    [detailId, incidents]
  );
  const manageIncident = useMemo(
    () => incidents.find((incident) => incident.id === manageId) ?? null,
    [incidents, manageId]
  );
  const trackingIncident = useMemo(
    () => incidents.find((incident) => incident.id === trackingId) ?? null,
    [incidents, trackingId]
  );

  const warehouseOptions = useMemo(
    () => [
      { value: 'all', label: 'Todas las bodegas' },
      ...INCIDENT_WAREHOUSES.map((warehouse) => ({
        value: warehouse.code,
        label: `${warehouse.city} — ${warehouse.code}`,
      })),
    ],
    []
  );

  const teamOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const incident of incidents) {
      map.set(
        incident.team.id,
        `${incident.team.driverName} · ${incident.team.vehicleName}`
      );
    }
    return [
      { value: 'all', label: 'Todos los equipos' },
      ...Array.from(map.entries()).map(([value, label]) => ({
        value,
        label,
      })),
    ];
  }, [incidents]);

  const motiveOptions = useMemo(() => {
    const motives = Array.from(
      new Set(incidents.map((incident) => incident.motive))
    );
    return [
      { value: 'all', label: 'Todos los motivos' },
      ...motives.map((motive) => ({ value: motive, label: motive })),
    ];
  }, [incidents]);

  const baseFiltered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return incidents.filter((incident) => {
      if (
        warehouseFilter !== 'all' &&
        incident.warehouse.code !== warehouseFilter
      ) {
        return false;
      }
      if (teamFilter !== 'all' && incident.team.id !== teamFilter) {
        return false;
      }
      if (motiveFilter !== 'all' && incident.motive !== motiveFilter) {
        return false;
      }
      if (!isIncidentInPeriod(incident.date, period, today)) {
        return false;
      }
      if (query) {
        const haystack = [
          incident.code,
          incident.dispatchCode,
          incident.orderCode,
          incident.client.name,
          incident.motive,
          incident.team.driverName,
          incident.team.vehicleName,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [
    incidents,
    motiveFilter,
    period,
    search,
    teamFilter,
    today,
    warehouseFilter,
  ]);

  const statusCounts = useMemo(() => {
    const counts: Record<IncidentStatusFilter, number> = {
      ALL: baseFiltered.length,
      PENDING: 0,
      IN_PROGRESS: 0,
      TO_EXECUTE: 0,
      RESOLVED: 0,
    };
    for (const incident of baseFiltered) {
      counts[incident.status] += 1;
    }
    return counts;
  }, [baseFiltered]);

  const kpis = useMemo<IncidentKpiCounts>(() => {
    const result: IncidentKpiCounts = {
      pending: 0,
      inProgress: 0,
      toExecute: 0,
      resolved: 0,
      underCustody: 0,
    };
    for (const incident of baseFiltered) {
      if (incident.status === 'PENDING') result.pending += 1;
      if (incident.status === 'IN_PROGRESS') result.inProgress += 1;
      if (incident.status === 'TO_EXECUTE') result.toExecute += 1;
      if (incident.status === 'RESOLVED') result.resolved += 1;
      if (incident.status !== 'RESOLVED') {
        result.underCustody +=
          computeIncidentTotals(incident).custodyUnderTransporter;
      }
    }
    return result;
  }, [baseFiltered]);

  const statusFiltered = useMemo(
    () =>
      statusFilter === 'ALL'
        ? baseFiltered
        : baseFiltered.filter(
            (incident) => incident.status === statusFilter
          ),
    [baseFiltered, statusFilter]
  );

  const pageRows = statusFiltered.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );

  const resetPage = () => setPageIndex(0);

  const kpiCards: Array<{
    key: keyof IncidentKpiCounts;
    label: string;
    value: number;
    valueClass: string;
    filter?: IncidentStatusFilter;
  }> = [
    {
      key: 'pending',
      label: 'Pendientes',
      value: kpis.pending,
      valueClass: 'text-red-600 dark:text-red-400',
      filter: 'PENDING',
    },
    {
      key: 'inProgress',
      label: 'En gestión',
      value: kpis.inProgress,
      valueClass: 'text-blue-600 dark:text-blue-400',
      filter: 'IN_PROGRESS',
    },
    {
      key: 'toExecute',
      label: 'Pendientes de ejecución',
      value: kpis.toExecute,
      valueClass: 'text-amber-600 dark:text-amber-400',
      filter: 'TO_EXECUTE',
    },
    {
      key: 'resolved',
      label: 'Resueltas',
      value: kpis.resolved,
      valueClass: 'text-gray-900 dark:text-slate-100',
      filter: 'RESOLVED',
    },
    {
      key: 'underCustody',
      label: 'Unidades bajo custodia',
      value: kpis.underCustody,
      valueClass: 'text-gray-900 dark:text-slate-100',
    },
  ];

  const exportCsv = () => {
    const header = [
      'Incidencia',
      'Fecha',
      'Hora',
      'Cliente',
      'Despacho',
      'Motivo',
      'Bodega',
      'Equipo de entrega',
      'Vehículo',
      'Unidades afectadas',
      'Unidades totales',
      'Estado',
    ];
    const lines = [header.join(',')];
    for (const incident of statusFiltered) {
      const total = incident.products.reduce(
        (sum, product) => sum + product.quantity,
        0
      );
      const affected = incident.products.reduce(
        (sum, product) => sum + product.affected,
        0
      );
      lines.push(
        [
          incident.code,
          formatNumericDate(incident.date),
          incident.time,
          incident.client.name,
          incident.dispatchCode,
          incident.motive,
          incident.warehouse.code,
          incident.team.driverName,
          incident.team.vehicleName,
          affected,
          total,
          INCIDENT_STATUS_META[incident.status].label,
        ]
          .map(csvCell)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `incidencias-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Incidencias exportadas.', {
      description: `${statusFiltered.length} registros exportados a CSV.`,
    });
  };

  const openIncidentWorkspace = (incident: Incident) => {
    setDetailId(null);
    if (incident.status === 'PENDING' || incident.status === 'IN_PROGRESS') {
      setManageId(incident.id);
      return;
    }
    setTrackingId(incident.id);
  };

  const handleSavePlan = (
    incident: Incident,
    payload: {
      responsible: string;
      observations: string;
      actions: IncidentAction[];
    },
    mode: 'resolve' | 'plan'
  ) => {
    const result = createResolutionPlan(incident.id, payload);
    if (!result) {
      toast.error('No se pudo guardar el plan de resolución.');
      return;
    }
    setManageId(null);
    if (mode === 'plan') {
      setTrackingId(incident.id);
      toast.success('Plan de resolución guardado.', {
        description: `${incident.code} · ${payload.actions.length} ${
          payload.actions.length === 1
            ? 'acción planificada'
            : 'acciones planificadas'
        }.`,
      });
      return;
    }
    completeAllActions(incident.id);
    const resolved = resolveIncident(incident.id);
    setTrackingId(incident.id);
    if (!resolved) {
      toast.error('No se pudo resolver la incidencia.', {
        description: 'Revisa las acciones y requisitos en el seguimiento.',
      });
      return;
    }
    toast.success('Incidencia resuelta correctamente.', {
      description: `${incident.code} · ${incident.client.name}`,
    });
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-gray-400 dark:text-slate-500">
        <Link
          href="/"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Inicio
        </Link>
        <span>›</span>
        <span>Logística</span>
        <span>›</span>
        <span className="font-medium text-gray-600 dark:text-slate-300">
          Incidencias
        </span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Incidencias logísticas
          </h1>
          <p className="mt-1 text-base text-gray-500 dark:text-slate-400">
            Resuelve y da seguimiento a las incidencias registradas durante
            las operaciones de entrega.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={exportCsv}
          className="h-9 gap-1.5 text-sm"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpiCards.map((card) => {
          const active = Boolean(
            card.filter && statusFilter === card.filter
          );
          const content = (
            <>
              <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
                {card.label}
              </p>
              <p className={cn('mt-1 text-3xl font-semibold', card.valueClass)}>
                {card.value}
              </p>
            </>
          );
          if (!card.filter) {
            return (
              <div
                key={card.key}
                className="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900"
              >
                {content}
              </div>
            );
          }
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setStatusFilter((current) =>
                  current === card.filter ? 'ALL' : card.filter!
                );
                resetPage();
              }}
              className={cn(
                'rounded-lg border bg-white px-4 py-3 text-left transition-colors dark:bg-slate-900',
                active
                  ? 'border-blue-400 ring-1 ring-blue-200 dark:border-blue-500 dark:ring-blue-500/30'
                  : 'border-gray-200 hover:border-blue-200 dark:border-slate-700 dark:hover:border-blue-800'
              )}
            >
              {content}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterDropdown
          icon={Warehouse}
          value={warehouseFilter}
          onChange={(value) => {
            setWarehouseFilter(value);
            resetPage();
          }}
          options={warehouseOptions}
          ariaLabel="Filtrar por bodega"
          className="w-44"
        />
        <FilterDropdown
          icon={Truck}
          value={teamFilter}
          onChange={(value) => {
            setTeamFilter(value);
            resetPage();
          }}
          options={teamOptions}
          ariaLabel="Filtrar por equipo"
          className="w-48"
        />
        <FilterDropdown
          icon={AlertTriangle}
          value={motiveFilter}
          onChange={(value) => {
            setMotiveFilter(value);
            resetPage();
          }}
          options={motiveOptions}
          ariaLabel="Filtrar por motivo"
          className="w-44"
        />
        <FilterDropdown
          icon={CalendarDays}
          value={period}
          onChange={(value) => {
            setPeriod(value);
            resetPage();
          }}
          options={INCIDENT_PERIODS}
          ariaLabel="Filtrar por periodo"
          className="w-36"
        />
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400 dark:text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              resetPage();
            }}
            placeholder="Buscar incidencia, cliente, PED u OD..."
            className="h-9 w-full rounded-md border border-gray-200 bg-white pl-8 pr-3 text-sm text-gray-800 outline-none transition-colors placeholder:text-gray-400 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-5 border-b border-gray-200 px-4 dark:border-slate-700">
          {INCIDENT_STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  resetPage();
                }}
                className={cn(
                  '-mb-px border-b-2 px-0.5 py-3 text-sm font-medium transition-colors',
                  active
                    ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {tab.label} ({statusCounts[tab.value]})
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px]">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
              <tr>
                {[
                  'Incidencia',
                  'Fecha y hora',
                  'Cliente / Despacho',
                  'Motivo',
                  'Bodega',
                  'Equipo de entrega',
                  'Unidades afectadas',
                  'Estado',
                  'Acciones',
                ].map((header) => (
                  <th
                    key={header}
                    className={cn(
                      'px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400',
                      header === 'Acciones' && 'text-right'
                    )}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center">
                    <AlertTriangle className="mx-auto mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
                    <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                      No hay incidencias para los filtros seleccionados.
                    </p>
                  </td>
                </tr>
              ) : (
                pageRows.map((incident) => {
                  const total = incident.products.reduce(
                    (sum, product) => sum + product.quantity,
                    0
                  );
                  const affected = incident.products.reduce(
                    (sum, product) => sum + product.affected,
                    0
                  );
                  return (
                    <tr
                      key={incident.id}
                      onClick={() => setDetailId(incident.id)}
                      className="cursor-pointer border-b border-gray-100 transition-colors last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setDetailId(incident.id);
                          }}
                          className="text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {incident.code}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-medium text-gray-800 dark:text-slate-200">
                          {formatNumericDate(incident.date)}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {incident.time}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-medium text-gray-800 dark:text-slate-200">
                          {incident.client.name}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {incident.dispatchCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600 dark:text-slate-300">
                        {incident.motive}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600 dark:text-slate-300">
                        {incident.warehouse.code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-medium text-gray-800 dark:text-slate-200">
                          {incident.team.driverName}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {incident.team.vehicleName}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-800 dark:text-slate-200">
                        {affected} de {total}
                      </td>
                      <td className="px-4 py-3">
                        <IncidentStatusBadge status={incident.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div
                          className="inline-flex items-center gap-1"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setDetailId(incident.id)}
                            aria-label={`Ver expediente de ${incident.code}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Acciones de ${incident.code}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => setDetailId(incident.id)}
                              >
                                <Eye className="mr-2 h-4 w-4" />
                                Ver expediente
                              </DropdownMenuItem>
                              {incident.status === 'PENDING' ||
                              incident.status === 'IN_PROGRESS' ? (
                                <DropdownMenuItem
                                  onClick={() =>
                                    openIncidentWorkspace(incident)
                                  }
                                >
                                  <AlertTriangle className="mr-2 h-4 w-4" />
                                  Resolver incidencia
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  onClick={() =>
                                    openIncidentWorkspace(incident)
                                  }
                                >
                                  <Eye className="mr-2 h-4 w-4" />
                                  {incident.status === 'RESOLVED'
                                    ? 'Ver resolución'
                                    : 'Ver seguimiento'}
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onClick={() =>
                                  toast('Exportar expediente', {
                                    description: `${incident.code} · ${incident.client.name}`,
                                  })
                                }
                              >
                                <Download className="mr-2 h-4 w-4" />
                                Exportar expediente
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <DataTablePagination
          page={pageIndex + 1}
          pageSize={pageSize}
          total={statusFiltered.length}
          onPageChange={(page) => setPageIndex(page - 1)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPageIndex(0);
          }}
          pageSizeOptions={[10, 20, 50]}
          itemLabel="incidencias"
        />
      </div>

      <IncidentDetailSheet
        incident={detailIncident}
        open={Boolean(detailIncident)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailId(null);
          }
        }}
        onManage={openIncidentWorkspace}
      />

      <IncidentManageSheet
        incident={manageIncident}
        open={Boolean(manageIncident)}
        onOpenChange={(open) => {
          if (!open) {
            setManageId(null);
          }
        }}
        onBackToDetail={(incident) => {
          setManageId(null);
          setDetailId(incident.id);
        }}
        onSavePlan={handleSavePlan}
      />

      <IncidentTrackingSheet
        incident={trackingIncident}
        open={Boolean(trackingIncident)}
        onOpenChange={(open) => {
          if (!open) {
            setTrackingId(null);
          }
        }}
        onOpenDetail={(incident) => {
          setTrackingId(null);
          setDetailId(incident.id);
        }}
        onExecuteAction={(incident, actionId) => {
          const result = executeAction(incident.id, actionId);
          if (!result) {
            toast.error('No se pudo actualizar la acción de resolución.');
            return;
          }
          toast.success('Acción de resolución actualizada.', {
            description: `${incident.code} · ${incident.client.name}`,
          });
        }}
        onResolve={(incident) => {
          const hasPending = incident.resolution.actions.some(
            (action) => action.status !== 'EXECUTED'
          );
          if (hasPending) {
            completeAllActions(incident.id);
          }
          const result = resolveIncident(incident.id);
          if (!result) {
            toast.error('No se puede resolver la incidencia.', {
              description:
                'Existen acciones pendientes o mercadería bajo custodia sin regularizar.',
            });
            return;
          }
          toast.success('Incidencia resuelta correctamente.', {
            description: `${incident.code} · ${incident.client.name}`,
          });
        }}
      />
    </div>
  );
}
