// frontend/src/features/warehouse/transfers/components/TransferDetailPage.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  History,
  MoreVertical,
  Package,
  PackageCheck,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useTransferStore } from '../stores/transfer-store';
import type { TransferStatus, WarehouseTransfer } from '../types/transfer.types';
import { formatUnits } from '../utils/transfer-incidents';
import { TransferStatusBadge } from './TransferStatusBadge';
import { ConfirmExitSheet } from './ConfirmExitSheet';
import { RegisterArrivalDialog } from './RegisterArrivalDialog';
import { RegisterReceptionSheet } from './RegisterReceptionSheet';
import { TransferIncidentsSection } from './TransferIncidentsSection';
import { ManageDifferencesSheet } from './ManageDifferencesSheet';
import { NewTransferSheet } from './NewTransferSheet';

interface Props {
  transferId: string;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

const STEP_LABELS = [
  'Pendiente',
  'En preparación',
  'En tránsito',
  'Recepción',
  'Completada',
];

const STATUS_INDEX: Record<TransferStatus, number> = {
  PENDING: 0,
  PREPARING: 1,
  IN_TRANSIT: 2,
  PENDING_RECEIPT: 3,
  COMPLETED: 4,
  WITH_DIFFERENCES: 3,
};

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
}

function totalRequested(transfer: WarehouseTransfer): number {
  return transfer.items.reduce((sum, item) => sum + item.requested, 0);
}

function totalSent(transfer: WarehouseTransfer): number {
  return transfer.items.reduce((sum, item) => sum + item.sent, 0);
}

function totalReceived(transfer: WarehouseTransfer): number {
  return transfer.items.reduce((sum, item) => sum + item.received, 0);
}

function SummaryStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Package;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
          {label}
        </p>
        <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
          {numberFormatter.format(value)}
        </p>
      </div>
      <Icon className="h-5 w-5 text-gray-400 dark:text-slate-500" />
    </div>
  );
}

export function TransferDetailPage({ transferId }: Props) {
  const code = decodeURIComponent(transferId);
  const transfer = useTransferStore((state) =>
    state.transfers.find((item) => item.code === code)
  );
  const fetchTransfers = useTransferStore((state) => state.fetchTransfers);
  const updateTransfer = useTransferStore((state) => state.updateTransfer);
  const syncTransferToContifico = useTransferStore(
    (state) => state.syncTransferToContifico
  );
  const registerReception = useTransferStore((state) => state.registerReception);
  const resolveIncident = useTransferStore((state) => state.resolveIncident);

  useEffect(() => {
    void fetchTransfers();
  }, [fetchTransfers]);
  const [editOpen, setEditOpen] = useState(false);
  const [syncingContifico, setSyncingContifico] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [arrivalOpen, setArrivalOpen] = useState(false);
  const [receptionOpen, setReceptionOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [initialIncidentId, setInitialIncidentId] = useState<string | null>(
    null
  );
  const [search, setSearch] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'arrival' && transfer?.status === 'IN_TRANSIT') {
      setArrivalOpen(true);
    }
    if (action === 'reception' && transfer?.status === 'PENDING_RECEIPT') {
      setReceptionOpen(true);
    }
    if (action === 'differences' && transfer?.status === 'WITH_DIFFERENCES') {
      setManageOpen(true);
    }
  }, [transfer?.status]);

  const openDifferences = (incidentId?: string) => {
    setInitialIncidentId(incidentId ?? null);
    setManageOpen(true);
  };

  const filteredItems = useMemo(() => {
    if (!transfer) {
      return [];
    }
    const query = search.trim().toLowerCase();
    if (!query) {
      return transfer.items;
    }
    return transfer.items.filter((item) =>
      `${item.productName} ${item.sku}`.toLowerCase().includes(query)
    );
  }, [search, transfer]);

  if (!transfer) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-4">
        <p className="text-sm text-gray-500 dark:text-slate-400">
          No se encontró la transferencia {code}.
        </p>
        <Button asChild variant="outline" className="gap-2">
          <Link href="/operations/warehouse/transfers">
            <ArrowLeft className="h-4 w-4" />
            Volver a transferencias
          </Link>
        </Button>
      </div>
    );
  }

  const currentIndex = STATUS_INDEX[transfer.status];
  const requested = totalRequested(transfer);
  const sent = totalSent(transfer);
  const received = totalReceived(transfer);

  const startPreparation = async () => {
    try {
      await updateTransfer(transfer.code, { status: 'PREPARING' });
      toast.success('Transferencia en preparación.');
    } catch {
      // handled by store toast
    }
  };

  const handleSyncContifico = async () => {
    if (syncingContifico) return;
    setSyncingContifico(true);
    try {
      const updated = await syncTransferToContifico(transfer.code);
      if (updated.contificoSync?.synced) {
        toast.success(
          `Transferencia sincronizada con Contífico${
            updated.contificoSync.movementCode
              ? ` (${updated.contificoSync.movementCode})`
              : ''
          }.`
        );
      } else {
        toast.warning('No se completó la sincronización con Contífico', {
          description:
            updated.contificoSync?.lastError ?? 'Revisa las bodegas y SKUs en Contífico.',
        });
      }
    } catch {
      toast.error('No se pudo sincronizar la transferencia con Contífico.');
    } finally {
      setSyncingContifico(false);
    }
  };

  const handleExit = async (payload: {
    transporter: WarehouseTransfer['transporter'];
    guide: WarehouseTransfer['guide'];
    shipDate: string;
    estimatedArrivalDate: string;
    notes: string;
  }) => {
    try {
      const updated = await updateTransfer(transfer.code, {
        status: 'IN_TRANSIT',
        transporter: payload.transporter,
        guide: payload.guide,
        shipDate: payload.shipDate,
        estimatedArrivalDate: payload.estimatedArrivalDate,
        notes: payload.notes,
        items: transfer.items.map((item) => ({ ...item, sent: item.requested })),
      });
      setExitOpen(false);
      if (updated.contificoSync?.synced) {
        toast.success(
          `Salida registrada en el ERP y Contífico${
            updated.contificoSync.movementCode
              ? ` (${updated.contificoSync.movementCode})`
              : ''
          }.`
        );
      } else if (updated.contificoSync?.lastError) {
        toast.warning(`Salida registrada en el ERP`, {
          description: updated.contificoSync.lastError,
        });
      } else {
        toast.success(
          `Salida registrada correctamente. La transferencia ${transfer.code} se encuentra en tránsito hacia ${transfer.destination.city} — ${transfer.destination.code}.`
        );
      }
    } catch {
      // handled by store toast
    }
  };

  const handleArrival = async (payload: {
    arrivalDate: string;
    arrivalTime: string;
    notes: string;
  }) => {
    try {
      await updateTransfer(transfer.code, {
        status: 'PENDING_RECEIPT',
        arrivalDate: payload.arrivalDate,
        arrivalTime: payload.arrivalTime,
        notes: payload.notes,
      });
      setArrivalOpen(false);
      toast.success(
        `Llegada registrada correctamente. La transferencia ${transfer.code} está pendiente de recepción en ${transfer.destination.city} — ${transfer.destination.code}.`
      );
    } catch {
      // handled by store toast
    }
  };

  const handleReception = (
    reception: NonNullable<WarehouseTransfer['reception']>,
    hasDifferences: boolean
  ) => {
    const incidentCount = reception.items.reduce(
      (sum, item) =>
        sum +
        (item.damaged > 0 ? 1 : 0) +
        (item.missing > 0 ? 1 : 0),
      0
    );
    const receivedTotal = reception.items.reduce(
      (sum, item) => sum + item.received,
      0
    );

    registerReception(transfer.code, reception);
    setReceptionOpen(false);

    if (hasDifferences) {
      toast.warning('Recepción registrada con diferencias', {
        description: `Se han generado ${incidentCount} incidencia${
          incidentCount === 1 ? '' : 's'
        } pendiente${incidentCount === 1 ? '' : 's'} de resolución.`,
        action: {
          label: 'Gestionar',
          onClick: () => openDifferences(),
        },
      });
      return;
    }

    toast.success('Transferencia completada correctamente', {
      description: transfer.orderNumber
        ? `Las ${receivedTotal} unidades fueron recibidas y conservan su reserva para el pedido ${transfer.orderNumber}.`
        : `Las ${receivedTotal} unidades fueron recibidas correctamente.`,
    });
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
        <Link href="/" className="hover:text-gray-600 dark:hover:text-slate-300">
          Inicio
        </Link>
        <span>›</span>
        <Link
          href="/operations/warehouse/inventory"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Bodega
        </Link>
        <span>›</span>
        <Link
          href="/operations/warehouse/transfers"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Transferencias
        </Link>
        <span>›</span>
        <span className="font-medium text-gray-600 dark:text-slate-300">
          {transfer.code}
        </span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
              Transferencia #{transfer.code}
            </h1>
            <TransferStatusBadge status={transfer.status} />
            {transfer.contificoSync?.synced ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Contífico: {transfer.contificoSync.movementCode || transfer.contificoSync.movementId}
              </span>
            ) : transfer.contificoSync?.lastError ? (
              <span
                title={transfer.contificoSync.lastError}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              >
                <AlertTriangle className="h-3 w-3" />
                Pendiente Contífico
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            {transfer.orderNumber ? `${transfer.orderNumber} · ` : ''}
            {transfer.type === 'ORDER' ? 'Por pedido' : 'Interna'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditOpen(true)}
            className="gap-1.5"
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar transferencia
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={syncingContifico}
            onClick={() => void handleSyncContifico()}
            className="gap-1.5"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', syncingContifico && 'animate-spin')}
            />
            {syncingContifico ? 'Sincronizando...' : 'Sincronizar Contífico'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir transferencia
          </Button>
          {transfer.status === 'PENDING' && (
            <Button
              size="sm"
              onClick={startPreparation}
              className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <Package className="h-3.5 w-3.5" />
              Iniciar preparación
            </Button>
          )}
          {transfer.status === 'PREPARING' && (
            <Button
              size="sm"
              onClick={() => setExitOpen(true)}
              className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <Truck className="h-3.5 w-3.5" />
              Confirmar salida
            </Button>
          )}
          {transfer.status === 'IN_TRANSIT' && (
            <Button
              size="sm"
              onClick={() => setArrivalOpen(true)}
              className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Registrar llegada
            </Button>
          )}
          {transfer.status === 'PENDING_RECEIPT' && (
            <Button
              size="sm"
              onClick={() => setReceptionOpen(true)}
              className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Registrar recepción
            </Button>
          )}
          {transfer.status === 'WITH_DIFFERENCES' && (
            <Button
              size="sm"
              onClick={() => openDifferences()}
              className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Gestionar diferencias
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() =>
                  toast(
                    transfer.guide
                      ? `Guía de remisión ${transfer.guide.number}`
                      : 'Guía de remisión pendiente',
                    {
                      description: transfer.guide
                        ? `Emitida el ${formatDate(transfer.guide.date)}.`
                        : 'Se genera al confirmar la salida de bodega.',
                    }
                  )
                }
              >
                <PackageCheck className="mr-2 h-4 w-4" />
                Consultar guía de remisión
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  toast('Historial de transferencia', {
                    description: 'El historial detallado se conectará al backend.',
                  })
                }
              >
                <History className="mr-2 h-4 w-4" />
                Ver historial
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid gap-4 rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 lg:grid-cols-[1fr_auto_1fr_1.4fr]">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Bodega de origen
          </p>
          <p className="mt-1 text-base font-semibold text-gray-900 dark:text-slate-100">
            {transfer.source.city} — {transfer.source.code}
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
            Responsable: {transfer.source.responsible}
          </p>
        </div>
        <div className="hidden items-center justify-center lg:flex">
          <ArrowRight className="h-5 w-5 text-gray-300 dark:text-slate-600" />
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Bodega de destino
          </p>
          <p className="mt-1 text-base font-semibold text-gray-900 dark:text-slate-100">
            {transfer.destination.city} — {transfer.destination.code}
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
            Responsable: {transfer.destination.responsible}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-3 dark:border-slate-800 lg:grid-cols-2 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Fecha de solicitud
            </p>
            <p className="mt-1 text-xs text-gray-700 dark:text-slate-300">
              {formatDate(transfer.requestDate)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Fecha de salida
            </p>
            <p className="mt-1 text-xs text-gray-700 dark:text-slate-300">
              {formatDate(transfer.shipDate)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              {transfer.arrivalDate ? 'Fecha de llegada' : 'Llegada estimada'}
            </p>
            <p className="mt-1 text-xs text-gray-700 dark:text-slate-300">
              {formatDate(transfer.arrivalDate ?? transfer.estimatedArrivalDate)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Estado
            </p>
            <TransferStatusBadge status={transfer.status} className="mt-1" />
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryStat
          icon={Package}
          label="Productos"
          value={transfer.items.length}
        />
        <SummaryStat
          icon={Package}
          label="Unidades requeridas"
          value={requested}
        />
        <SummaryStat icon={Truck} label="Unidades enviadas" value={sent} />
        <SummaryStat
          icon={PackageCheck}
          label="Unidades recibidas"
          value={received}
        />
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex overflow-x-auto pb-1">
          <ol className="flex min-w-[760px] items-start">
            {STEP_LABELS.map((baseLabel, index) => {
              const isCompleted = transfer.status === 'COMPLETED';
              const done = isCompleted || index < currentIndex;
              const active = !isCompleted && index === currentIndex;
              const isDifferenceStep =
                active && transfer.status === 'WITH_DIFFERENCES';
              const label =
                index === 3 && transfer.status === 'WITH_DIFFERENCES'
                  ? 'Con diferencias'
                  : index === 3 && transfer.status === 'PENDING_RECEIPT'
                    ? 'Pendiente de recepción'
                    : baseLabel;
              return (
                <li
                  key={baseLabel}
                  className="relative flex flex-1 flex-col items-center px-1 text-center"
                >
                  {index < STEP_LABELS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute left-1/2 top-3 h-[2px] w-full',
                        done
                          ? 'bg-emerald-500'
                          : 'bg-gray-200 dark:bg-slate-700'
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      'relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-semibold',
                      done && 'border-emerald-500 bg-emerald-500 text-white',
                      isDifferenceStep &&
                        'border-amber-500 bg-amber-500 text-white ring-4 ring-amber-100 dark:ring-amber-500/20',
                      active &&
                        !isDifferenceStep &&
                        'border-blue-600 bg-white text-blue-600 ring-4 ring-blue-100 dark:bg-slate-900 dark:text-blue-400 dark:ring-blue-500/20',
                      !done &&
                        !active &&
                        'border-gray-300 bg-white text-gray-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500'
                    )}
                  >
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : isDifferenceStep ? (
                      index + 1
                    ) : active ? (
                      <span className="h-2 w-2 rounded-full bg-blue-600" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      'mt-2 text-[11px] font-semibold',
                      isDifferenceStep
                        ? 'text-amber-600 dark:text-amber-300'
                        : active
                          ? 'text-blue-600 dark:text-blue-400'
                          : done
                            ? 'text-gray-900 dark:text-slate-100'
                            : 'text-gray-500 dark:text-slate-400'
                    )}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Productos de la transferencia
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por producto o SKU..."
              className="h-8 pl-8 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-xs">
            <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Producto</th>
                <th className="px-4 py-2 text-left font-medium">Ubicación de origen</th>
                <th className="px-4 py-2 text-right font-medium">Requerido</th>
                <th className="px-4 py-2 text-right font-medium">Enviado</th>
                <th className="px-4 py-2 text-right font-medium">Recibido</th>
                <th className="px-4 py-2 text-right font-medium">
                  Pendiente de recepción
                </th>
                <th className="w-12 px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-gray-500 dark:text-slate-400">
                    No se encontraron productos.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const pending = Math.max(0, item.requested - item.received);
                  return (
                    <tr
                      key={item.id}
                      className="border-t border-gray-100 dark:border-slate-800"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <ProductThumbnail
                            src={item.imageUrl}
                            alt={item.productName}
                            size="sm"
                          />
                          <div>
                            <p className="text-xs font-medium text-gray-900 dark:text-slate-100">
                              {item.productName}
                            </p>
                            <p className="text-[10px] text-gray-400 dark:text-slate-500">
                              SKU: {item.sku}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                        {item.originLocation}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 dark:text-slate-300">
                        {numberFormatter.format(item.requested)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 dark:text-slate-300">
                        {numberFormatter.format(item.sent)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 dark:text-slate-300">
                        {numberFormatter.format(item.received)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-amber-600 dark:text-amber-300">
                        {numberFormatter.format(pending)}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label="Acciones del producto"
                              className="rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() =>
                                toast('Detalle de producto', {
                                  description: item.productName,
                                })
                              }
                            >
                              <Eye className="mr-2 h-4 w-4" />
                              Ver producto
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <TransferIncidentsSection transfer={transfer} onManage={openDifferences} />

      <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-gray-100 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Documentos asociados
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Documento</th>
                <th className="px-4 py-2 text-left font-medium">Número</th>
                <th className="px-4 py-2 text-left font-medium">Fecha</th>
                <th className="px-4 py-2 text-left font-medium">Estado</th>
                <th className="px-4 py-2 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-gray-100 dark:border-slate-800">
                <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                  Guía de remisión
                </td>
                <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                  {transfer.guide?.number ?? 'Sin generar'}
                </td>
                <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                  {formatDate(transfer.guide?.date ?? null)}
                </td>
                <td className="px-4 py-3">
                  {transfer.guide?.status === 'AUTHORIZED' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Autorizada
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] text-gray-500 dark:text-slate-400">
                      <CalendarDays className="h-3 w-3" />
                      Pendiente de emisión
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {transfer.guide ? (
                    <span className="inline-flex items-center gap-2 text-gray-400">
                      <button
                        type="button"
                        onClick={() =>
                          toast('Vista previa de guía', {
                            description: transfer.guide?.number,
                          })
                        }
                        aria-label="Ver guía"
                        className="rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          toast('Descarga de guía', {
                            description: transfer.guide?.number,
                          })
                        }
                        aria-label="Descargar guía"
                        className="rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-800"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    </span>
                  ) : (
                    <span className="text-gray-300 dark:text-slate-600">—</span>
                  )}
                </td>
              </tr>
              {transfer.inboundDocuments.length === 0 ? (
                <tr className="border-t border-gray-100 dark:border-slate-800">
                  <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                    Documento de ingreso
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                    Sin generar
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                    Sin fecha
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 text-[10px] text-gray-500 dark:text-slate-400">
                      <CalendarDays className="h-3 w-3" />
                      Pendiente de recepción
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="text-gray-300 dark:text-slate-600">—</span>
                  </td>
                </tr>
              ) : (
                transfer.inboundDocuments.map((document) => {
                  const label =
                    transfer.inboundDocuments.length > 1
                      ? document.kind === 'INITIAL'
                        ? `Documento de ingreso inicial (${formatUnits(
                            document.units
                          )})`
                        : `Documento de ingreso complementario (${formatUnits(
                            document.units
                          )})`
                      : 'Documento de ingreso';
                  return (
                    <tr
                      key={document.number}
                      className="border-t border-gray-100 dark:border-slate-800"
                    >
                      <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                        {label}
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                        {document.number}
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                        {formatDate(document.date)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Generado
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-flex items-center gap-2 text-gray-400">
                          <button
                            type="button"
                            onClick={() =>
                              toast('Vista previa de ingreso', {
                                description: document.number,
                              })
                            }
                            aria-label="Ver ingreso"
                            className="rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              toast('Descarga de ingreso', {
                                description: document.number,
                              })
                            }
                            aria-label="Descargar ingreso"
                            className="rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-800"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {(transfer.contificoSync?.synced || transfer.contificoSync?.lastError) && (
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2 text-[10px] font-medium dark:border-slate-800',
              transfer.contificoSync?.synced
                ? 'bg-emerald-50/50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'bg-amber-50/60 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              {transfer.contificoSync?.synced
                ? `Sincronizado con Contífico (TRA: ${
                    transfer.contificoSync.movementCode || transfer.contificoSync.movementId
                  })`
                : `Contífico: ${transfer.contificoSync?.lastError}`}
            </span>
          </div>
        )}
      </section>

      <NewTransferSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        editingTransfer={transfer}
      />

      <ConfirmExitSheet
        transfer={transfer}
        open={exitOpen}
        onOpenChange={setExitOpen}
        onConfirm={handleExit}
      />

      <RegisterArrivalDialog
        transfer={transfer}
        open={arrivalOpen}
        onOpenChange={setArrivalOpen}
        onConfirm={handleArrival}
      />

      <RegisterReceptionSheet
        transfer={transfer}
        open={receptionOpen}
        onOpenChange={setReceptionOpen}
        onConfirm={handleReception}
      />

      <ManageDifferencesSheet
        transfer={transfer}
        open={manageOpen}
        onOpenChange={(next) => {
          setManageOpen(next);
          if (!next) {
            setInitialIncidentId(null);
          }
        }}
        initialIncidentId={initialIncidentId}
        onResolve={(incidentId, resolution) =>
          resolveIncident(transfer.code, incidentId, resolution)
        }
      />
    </div>
  );
}
