// frontend/src/features/warehouse/counts/components/CountDetailPage.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  Info,
  Link2,
  MoreVertical,
  Play,
  Printer,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useCountStore } from '../stores/count-store';
import type {
  CountFindingInput,
  CountResolutionInput,
  CountStatus,
  InventoryCount,
} from '../types/inventory-count.types';
import {
  COUNT_TYPE_LABEL,
  getZoneDescription,
} from '../utils/count-catalog';
import {
  isDifferenceRecord,
  recordDifference,
  signedUnits,
  summarizeResolutions,
} from '../utils/count-resolution';
import { CountApprovalDialog } from './CountApprovalDialog';
import { CountExecutionPanel } from './CountExecutionPanel';
import { CountFinalizeDialog } from './CountFinalizeDialog';
import { CountProcessingDialog } from './CountProcessingDialog';
import { CountStartDialog } from './CountStartDialog';
import { CountStatusBadge } from './CountStatusBadge';
import { RegisterFindingDialog } from './RegisterFindingDialog';
import { ResolveDifferenceDialog } from './ResolveDifferenceDialog';

interface Props {
  countId: string;
}

const TIMELINE_LABELS = ['Pendiente', 'En conteo', 'En revisión', 'Completado'];

const STATUS_INDEX: Record<CountStatus, number> = {
  PENDING: 0,
  IN_PROGRESS: 1,
  REVIEW: 2,
  COMPLETED: 3,
};

const numberFormatter = new Intl.NumberFormat('es-EC');

function formatDate(value: string): string {
  const date = new Date(
    value.includes('T') ? value : `${value}T12:00:00`
  );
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

function progressPercentage(counted: number, estimated: number): number {
  if (estimated <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((counted / estimated) * 100));
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
        {typeof value === 'number' ? numberFormatter.format(value) : value}
      </p>
    </div>
  );
}

function ScopeProgress({
  counted,
  estimated,
  status,
}: {
  counted: number;
  estimated: number;
  status: CountStatus;
}) {
  const percentage = progressPercentage(counted, estimated);
  return (
    <div className="flex min-w-[110px] items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
        <div
          className={cn(
            'h-1.5 rounded-full',
            status === 'PENDING'
              ? 'bg-gray-300 dark:bg-slate-600'
              : status === 'IN_PROGRESS'
                ? 'bg-blue-600 dark:bg-blue-500'
                : 'bg-emerald-500 dark:bg-emerald-400'
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="w-10 shrink-0 text-right text-[10px] text-gray-500 dark:text-slate-400">
        {numberFormatter.format(counted)}/{numberFormatter.format(estimated)}
      </span>
    </div>
  );
}

function scopeInfoMessage(count: InventoryCount): string {
  if (count.status === 'PENDING') {
    return 'El conteo se encuentra pendiente de inicio. Al iniciarlo, se actualizará el alcance según las existencias registradas en las ubicaciones seleccionadas y se habilitará el registro de cantidades físicas.';
  }
  if (count.status === 'IN_PROGRESS') {
    return 'El conteo está en curso. Registra las cantidades físicas de cada ubicación para completar el alcance y calcular las diferencias.';
  }
  if (count.status === 'REVIEW') {
    return 'El conteo físico fue finalizado. Las diferencias detectadas se encuentran en revisión antes de generar ajustes de inventario.';
  }
  return 'El conteo fue completado y las diferencias aprobadas. Los ajustes de inventario fueron generados correctamente.';
}

export function CountDetailPage({ countId }: Props) {
  const router = useRouter();
  const counts = useCountStore((state) => state.counts);
  const fetchCounts = useCountStore((state) => state.fetchCounts);
  const startCount = useCountStore((state) => state.startCount);

  useEffect(() => {
    void fetchCounts();
  }, [fetchCounts]);
  const initializeCountRecords = useCountStore(
    (state) => state.initializeCountRecords
  );
  const updateCountRecord = useCountStore(
    (state) => state.updateCountRecord
  );
  const completeCountRecords = useCountStore(
    (state) => state.completeCountRecords
  );
  const addCountFinding = useCountStore(
    (state) => state.addCountFinding
  );
  const finalizeCount = useCountStore((state) => state.finalizeCount);
  const resolveCountRecord = useCountStore(
    (state) => state.resolveCountRecord
  );
  const approveCount = useCountStore((state) => state.approveCount);
  const retryAdjustmentSync = useCountStore(
    (state) => state.retryAdjustmentSync
  );
  const [scopeSearch, setScopeSearch] = useState('');
  const [startOpen, setStartOpen] = useState(false);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [findingOpen, setFindingOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveRecordId, setResolveRecordId] = useState<string | null>(null);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [processingOpen, setProcessingOpen] = useState(false);
  const [selectedLocationCode, setSelectedLocationCode] = useState('');

  const count = useMemo(
    () =>
      counts.find(
        (candidate) =>
          candidate.code.toLowerCase() === countId.toLowerCase()
      ) ?? null,
    [countId, counts]
  );

  useEffect(() => {
    if (!count) {
      return;
    }
    if (
      count.type === 'LOCATION' &&
      count.status === 'IN_PROGRESS' &&
      count.locations.length > 0 &&
      count.locations.every((location) => location.records.length === 0)
    ) {
      initializeCountRecords(count.code);
    }
  }, [count, initializeCountRecords]);

  useEffect(() => {
    if (!count || count.locations.length === 0) {
      return;
    }
    if (
      selectedLocationCode &&
      count.locations.some(
        (location) => location.code === selectedLocationCode
      )
    ) {
      return;
    }
    let target = count.locations[0];
    if (count.status === 'REVIEW' || count.status === 'COMPLETED') {
      target =
        count.locations.find((location) =>
          location.records.some(
            (record) =>
              record.counted !== null && record.counted !== record.expected
          )
        ) ?? target;
    } else {
      target =
        count.locations.find((location) => {
          const counted = location.records.filter(
            (record) => record.counted !== null
          ).length;
          return counted > 0 && counted < location.records.length;
        }) ??
        count.locations.find((location) =>
          location.records.some((record) => record.counted === null)
        ) ??
        target;
    }
    setSelectedLocationCode(target.code);
  }, [count, selectedLocationCode]);

  if (!count) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-5">
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <ClipboardList className="mb-3 h-8 w-8 text-gray-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
            No se encontró el conteo solicitado.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push('/operations/warehouse/counts')}
            className="mt-4 gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a conteos
          </Button>
        </div>
      </div>
    );
  }

  const currentIndex = STATUS_INDEX[count.status];
  const progress = progressPercentage(
    count.countedRecords,
    count.estimatedRecords
  );
  const search = scopeSearch.trim().toLowerCase();

  const filteredLocations = count.locations.filter(
    (location) =>
      !search ||
      location.code.toLowerCase().includes(search) ||
      location.zone.toLowerCase().includes(search)
  );

  const filteredVariants = count.variants.filter(
    (variant) =>
      !search ||
      variant.name.toLowerCase().includes(search) ||
      variant.sku.toLowerCase().includes(search)
  );

  const locationRecords = count.locations.flatMap(
    (location) => location.records
  );
  const totalRecordRows = locationRecords.length;
  const countedRecordRows = locationRecords.filter(
    (record) => record.counted !== null
  ).length;
  const allCounted =
    totalRecordRows > 0 && countedRecordRows === totalRecordRows;
  const resolutionSummary = summarizeResolutions(locationRecords);
  const adjustmentRecords = locationRecords.filter(
    (record) =>
      isDifferenceRecord(record) && record.resolution?.type === 'ADJUSTMENT'
  );
  const executedAdjustments = count.adjustments.filter(
    (adjustment) => adjustment.status === 'SYNCED'
  ).length;
  const showReviewStats =
    (count.status === 'REVIEW' || count.status === 'COMPLETED') &&
    totalRecordRows > 0;
  const showExecution =
    count.type === 'LOCATION' &&
    totalRecordRows > 0 &&
    (count.status === 'IN_PROGRESS' ||
      count.status === 'REVIEW' ||
      count.status === 'COMPLETED');
  const selectedLocation =
    count.locations.find(
      (location) => location.code === selectedLocationCode
    ) ?? null;
  const selectedRecord =
    selectedLocation?.records.find(
      (record) => record.id === resolveRecordId
    ) ?? null;

  const handleStartConfirm = () => {
    startCount(count.code);
    setStartOpen(false);
    setSelectedLocationCode('');
  };

  const handleFinalizeConfirm = () => {
    finalizeCount(count.code);
    setFinalizeOpen(false);
    setSelectedLocationCode('');
    toast.success('Conteo enviado a revisión.', {
      description: `El conteo ${count.code} está listo para la revisión de diferencias.`,
    });
  };

  const handleFindingSubmit = (finding: CountFindingInput) => {
    if (!selectedLocation) {
      return;
    }
    addCountFinding(count.code, selectedLocation.code, finding);
    setFindingOpen(false);
    toast.success('Hallazgo registrado correctamente', {
      description: `Se agregaron ${finding.quantity} ${
        finding.quantity === 1 ? 'unidad' : 'unidades'
      } de ${finding.name} al conteo de la ubicación ${selectedLocation.code}.`,
    });
  };

  const handleResolveSubmit = (
    recordId: string,
    resolution: CountResolutionInput
  ) => {
    if (!selectedLocation) {
      return;
    }
    resolveCountRecord(
      count.code,
      selectedLocation.code,
      recordId,
      resolution
    );
    setResolveOpen(false);
    setResolveRecordId(null);
    toast.success(
      resolution.type === 'RECOUNT'
        ? 'Reconteo solicitado correctamente.'
        : resolution.type === 'RECONCILE'
          ? 'Movimiento conciliado correctamente.'
          : 'Resolución registrada correctamente.',
      {
        description:
          resolution.type === 'ADJUSTMENT'
            ? 'El ajuste de inventario se ejecutará después de aprobar el conteo.'
            : resolution.type === 'RECOUNT'
              ? 'La diferencia permanecerá pendiente hasta completar el reconteo.'
              : resolution.type === 'RECONCILE'
                ? `La diferencia quedó conciliada con el movimiento ${resolution.movementReference}.`
                : 'La reubicación quedó registrada para la revisión del conteo.',
      }
    );
  };

  const handleApproveConfirm = (observations: string) => {
    approveCount(count.code, observations);
    setApprovalOpen(false);
    if (adjustmentRecords.length > 0) {
      setProcessingOpen(true);
    } else {
      toast.success('Conteo aprobado y completado correctamente.');
    }
  };

  const handleRetrySync = () => {
    retryAdjustmentSync(count.code);
    setProcessingOpen(true);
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
          href="/operations/warehouse/counts"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Conteos
        </Link>
        <span>›</span>
        <span className="font-medium text-gray-600 dark:text-slate-300">
          {count.code}
        </span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Conteo #{count.code}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Conteo {COUNT_TYPE_LABEL[count.type].toLowerCase()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Acciones">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" />
                Imprimir conteo
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  toast('Alcance del conteo', {
                    description: `${count.code} · ${COUNT_TYPE_LABEL[count.type]} · ${count.estimatedRecords} registros estimados.`,
                  })
                }
              >
                <Download className="mr-2 h-4 w-4" />
                Exportar alcance
              </DropdownMenuItem>
              {count.status === 'IN_PROGRESS' && !allCounted && (
                <DropdownMenuItem
                  onClick={() => {
                    completeCountRecords(count.code);
                    toast.info('Registros pendientes completados.', {
                      description:
                        'Se registraron las cantidades esperadas para los registros pendientes.',
                    });
                  }}
                >
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Completar registros pendientes
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {count.status === 'PENDING' && (
            <Button
              size="sm"
              onClick={() => setStartOpen(true)}
              className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <Play className="h-3.5 w-3.5" />
              Iniciar conteo
            </Button>
          )}
          {count.status === 'IN_PROGRESS' && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => toast.success('Avance guardado correctamente.')}
                className="gap-1.5"
              >
                <Save className="h-3.5 w-3.5" />
                Guardar avance
              </Button>
              <Button
                variant={allCounted ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFinalizeOpen(true)}
                disabled={!allCounted}
                className={cn(
                  'gap-1.5',
                  allCounted &&
                    'bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100'
                )}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Finalizar conteo
              </Button>
            </>
          )}
          {count.status === 'REVIEW' &&
            !count.approval &&
            resolutionSummary.allResolved && (
              <Button
                size="sm"
                onClick={() => setApprovalOpen(true)}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Aprobar conteo
              </Button>
            )}
          {count.status === 'REVIEW' &&
            count.approval?.syncStatus === 'ERROR' && (
              <Button
                size="sm"
                onClick={handleRetrySync}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reintentar sincronización
              </Button>
            )}
          {count.status === 'REVIEW' &&
            count.approval?.syncStatus === 'PROCESSING' && (
              <Button
                size="sm"
                onClick={() => setProcessingOpen(true)}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Continuar sincronización
              </Button>
            )}
          {count.status === 'COMPLETED' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                toast('Reporte del conteo', {
                  description: `${count.code} · ${count.countedRecords}/${count.estimatedRecords} registros verificados · ${count.differences ?? 0} diferencias resueltas.`,
                })
              }
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar reporte
            </Button>
          )}
        </div>
      </div>

      <div className="grid overflow-hidden rounded-lg border border-gray-200 bg-white text-xs dark:border-slate-700 dark:bg-slate-900 sm:grid-cols-5 sm:divide-x sm:divide-gray-200 dark:sm:divide-slate-800">
        <div className="px-4 py-3">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Bodega
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {count.warehouse.city} — {count.warehouse.code}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Tipo de conteo
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {COUNT_TYPE_LABEL[count.type]}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Responsable
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {count.responsible}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Fecha programada
          </p>
          <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
            {formatDate(count.scheduledDate)}
          </p>
        </div>
        <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800 sm:border-t-0">
          <p className="text-[9px] font-medium uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Estado
          </p>
          <div className="mt-1">
            <CountStatusBadge status={count.status} />
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {showReviewStats ? (
          count.status === 'COMPLETED' ? (
            <>
              <StatCard
                label="Registros verificados"
                value={`${numberFormatter.format(
                  count.countedRecords
                )}/${numberFormatter.format(count.estimatedRecords)}`}
              />
              <StatCard
                label="Diferencias resueltas"
                value={`${resolutionSummary.resolvedDifferences}/${resolutionSummary.withDifference}`}
              />
              <StatCard
                label="Ajustes ejecutados"
                value={`${executedAdjustments}/${count.adjustments.length}`}
              />
              <StatCard
                label="Movimientos conciliados"
                value={resolutionSummary.reconciledMovements}
              />
            </>
          ) : resolutionSummary.allResolved ? (
            <>
              <StatCard
                label="Registros contados"
                value={`${numberFormatter.format(
                  count.countedRecords
                )}/${numberFormatter.format(count.estimatedRecords)}`}
              />
              <StatCard
                label="Sin diferencias"
                value={resolutionSummary.withoutDifference}
              />
              <StatCard
                label="Diferencias resueltas"
                value={`${resolutionSummary.resolvedDifferences}/${resolutionSummary.withDifference}`}
              />
              <StatCard
                label="Pendientes de resolución"
                value={resolutionSummary.pendingDifferences}
              />
            </>
          ) : (
            <>
              <StatCard
                label="Registros contados"
                value={`${numberFormatter.format(
                  count.countedRecords
                )}/${numberFormatter.format(count.estimatedRecords)}`}
              />
              <StatCard
                label="Sin diferencias"
                value={resolutionSummary.withoutDifference}
              />
              <StatCard
                label="Con diferencias"
                value={resolutionSummary.withDifference}
              />
              <StatCard
                label="Hallazgos"
                value={resolutionSummary.findings}
              />
            </>
          )
        ) : (
          <>
            <StatCard
              label="Ubicaciones"
              value={count.estimatedLocations}
            />
            <StatCard
              label={
                count.status === 'PENDING'
                  ? 'Registros estimados'
                  : 'Registros de conteo'
              }
              value={count.estimatedRecords}
            />
            <StatCard
              label="Registros contados"
              value={count.countedRecords}
            />
            <StatCard label="Progreso" value={`${progress}%`} />
          </>
        )}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex overflow-x-auto pb-1">
          <ol className="flex min-w-[620px] items-start">
            {TIMELINE_LABELS.map((label, index) => {
              const isCompleted = count.status === 'COMPLETED';
              const done = isCompleted || index < currentIndex;
              const active = !isCompleted && index === currentIndex;
              const activeStatus = active ? count.status : null;
              return (
                <li
                  key={label}
                  className="relative flex flex-1 flex-col items-center px-1 text-center"
                >
                  {index < TIMELINE_LABELS.length - 1 && (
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
                      activeStatus === 'PENDING' &&
                        'border-amber-500 bg-amber-500 text-white ring-4 ring-amber-100 dark:ring-amber-500/20',
                      activeStatus === 'IN_PROGRESS' &&
                        'border-blue-600 bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-500/20',
                      activeStatus === 'REVIEW' &&
                        'border-violet-600 bg-violet-600 text-white ring-4 ring-violet-100 dark:ring-violet-500/20',
                      !done &&
                        !active &&
                        'border-gray-300 bg-white text-gray-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500'
                    )}
                  >
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : activeStatus === 'PENDING' ? (
                      <Clock className="h-3.5 w-3.5" />
                    ) : activeStatus === 'REVIEW' ? (
                      <ClipboardCheck className="h-3.5 w-3.5" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      'mt-2 text-[11px] font-semibold',
                      activeStatus === 'PENDING'
                        ? 'text-amber-600 dark:text-amber-300'
                        : activeStatus === 'REVIEW'
                          ? 'text-violet-600 dark:text-violet-300'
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

      {count.status === 'IN_PROGRESS' &&
        (allCounted ? (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[10px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Todos los registros han sido contados. El conteo físico está listo
              para enviarse a revisión.
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              El conteo físico se encuentra en ejecución. Registra las
              cantidades encontradas en cada ubicación. Las existencias
              esperadas se mostrarán durante la revisión.
            </span>
          </div>
        ))}

      {count.status === 'REVIEW' &&
        (resolutionSummary.allResolved ? (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[10px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Todas las diferencias han sido resueltas. El conteo está listo
              para su aprobación.
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              El conteo físico ha finalizado. Revise las diferencias y
              determine su resolución antes de aprobar los ajustes de
              inventario.
            </span>
          </div>
        ))}

      {count.status === 'COMPLETED' && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[10px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            El conteo ha sido completado. Todos los ajustes de inventario
            fueron procesados y sincronizados correctamente.
          </span>
        </div>
      )}

      {showExecution && (
        <CountExecutionPanel
          count={count}
          selectedLocationCode={selectedLocationCode}
          onSelectLocation={setSelectedLocationCode}
          onRegisterFinding={() => setFindingOpen(true)}
          onUpdateRecord={(locationCode, recordId, counted) =>
            updateCountRecord(count.code, locationCode, recordId, counted)
          }
          onResolveRecord={(recordId) => {
            setResolveRecordId(recordId);
            setResolveOpen(true);
          }}
        />
      )}

      {count.status === 'REVIEW' && resolutionSummary.allResolved && (
        <p className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Las resoluciones han sido registradas correctamente. Los ajustes de
          inventario se ejecutarán únicamente después de aprobar el conteo.
        </p>
      )}

      {!showExecution && (
      <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Alcance del conteo
          </h2>
          {count.type !== 'GENERAL' && (
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <Input
                value={scopeSearch}
                onChange={(event) => setScopeSearch(event.target.value)}
                placeholder={
                  count.type === 'LOCATION'
                    ? 'Buscar por ubicación...'
                    : 'Buscar por producto o SKU...'
                }
                className="h-8 pl-8 pr-8 text-xs"
              />
              {scopeSearch && (
                <button
                  type="button"
                  onClick={() => setScopeSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {count.type === 'GENERAL' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Zona</th>
                  <th className="px-4 py-2 text-left font-medium">
                    Descripción
                  </th>
                  <th className="px-4 py-2 text-left font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {count.zones.map((zone) => (
                  <tr
                    key={zone}
                    className="border-t border-gray-100 dark:border-slate-800"
                  >
                    <td className="px-4 py-3 font-medium text-gray-800 dark:text-slate-200">
                      {zone}
                    </td>
                    <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                      {getZoneDescription(zone) ?? 'Incluida en el alcance'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                        <Check className="h-3 w-3" />
                        Incluida
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : count.type === 'LOCATION' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Ubicación</th>
                  <th className="px-4 py-2 text-left font-medium">Zona</th>
                  <th className="px-4 py-2 text-right font-medium">
                    Variantes registradas
                  </th>
                  <th className="px-4 py-2 text-left font-medium">Progreso</th>
                  <th className="px-4 py-2 text-left font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredLocations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center text-gray-500 dark:text-slate-400"
                    >
                      No se encontraron ubicaciones.
                    </td>
                  </tr>
                ) : (
                  filteredLocations.map((location) => (
                    <tr
                      key={location.code}
                      className="border-t border-gray-100 dark:border-slate-800"
                    >
                      <td className="px-4 py-3 font-medium text-gray-800 dark:text-slate-200">
                        {location.code}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                        {location.zone}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 dark:text-slate-300">
                        {location.variants}
                      </td>
                      <td className="px-4 py-3">
                        <ScopeProgress
                          counted={location.countedRecords}
                          estimated={location.estimatedRecords}
                          status={count.status}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <CountStatusBadge status={count.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Variante</th>
                  <th className="px-4 py-2 text-left font-medium">SKU</th>
                  <th className="px-4 py-2 text-right font-medium">
                    Ubicaciones registradas
                  </th>
                  <th className="px-4 py-2 text-left font-medium">Progreso</th>
                  <th className="px-4 py-2 text-left font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredVariants.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center text-gray-500 dark:text-slate-400"
                    >
                      No se encontraron productos.
                    </td>
                  </tr>
                ) : (
                  filteredVariants.map((variant) => (
                    <tr
                      key={variant.variantId}
                      className="border-t border-gray-100 dark:border-slate-800"
                    >
                      <td className="px-4 py-3 font-medium text-gray-800 dark:text-slate-200">
                        {variant.name}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                        {variant.sku}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 dark:text-slate-300">
                        {variant.locations}
                      </td>
                      <td className="px-4 py-3">
                        <ScopeProgress
                          counted={variant.countedRecords}
                          estimated={variant.estimatedRecords}
                          status={count.status}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <CountStatusBadge status={count.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-start gap-2 border-t border-blue-100 bg-blue-50/40 px-4 py-2.5 text-[10px] text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{scopeInfoMessage(count)}</span>
        </div>
      </section>
      )}

      {count.status === 'COMPLETED' && count.approval && (
        <>
          <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-gray-100 px-4 py-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                Movimientos de inventario asociados
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-xs">
                <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">
                      Movimiento
                    </th>
                    <th className="px-4 py-2 text-left font-medium">
                      Producto
                    </th>
                    <th className="px-4 py-2 text-left font-medium">
                      Ubicación
                    </th>
                    <th className="px-4 py-2 text-left font-medium">Tipo</th>
                    <th className="px-4 py-2 text-right font-medium">
                      Cantidad
                    </th>
                    <th className="px-4 py-2 text-left font-medium">
                      Sincronización
                    </th>
                    <th className="px-4 py-2 text-right font-medium">
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {count.adjustments.map((adjustment) => (
                    <tr
                      key={adjustment.id}
                      className="border-t border-gray-100 dark:border-slate-800"
                    >
                      <td className="px-4 py-3 font-semibold text-gray-800 dark:text-slate-200">
                        {adjustment.movementCode}
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                        {adjustment.productName}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                        {adjustment.locationCode}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                        Ajuste{' '}
                        {adjustment.quantity < 0 ? 'negativo' : 'positivo'}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-medium',
                          adjustment.quantity < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-300'
                        )}
                      >
                        {signedUnits(adjustment.quantity)} unidades
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Sincronizado con Contifico
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            toast('Movimiento de inventario', {
                              description: `${adjustment.movementCode} · ${adjustment.productName} · ${signedUnits(adjustment.quantity)} unidades.`,
                            })
                          }
                          className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Ver movimiento
                        </button>
                      </td>
                    </tr>
                  ))}
                  {count.locations.flatMap((location) =>
                    location.records
                      .filter(
                        (record) => record.resolution?.type === 'RECONCILE'
                      )
                      .map((record) => (
                        <tr
                          key={`${record.id}-movement`}
                          className="border-t border-gray-100 dark:border-slate-800"
                        >
                          <td className="px-4 py-3 font-semibold text-gray-800 dark:text-slate-200">
                            {record.resolution?.movementReference}
                          </td>
                          <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                            {record.name}
                          </td>
                          <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                            {location.code}
                          </td>
                          <td className="px-4 py-3 text-gray-600 dark:text-slate-300">
                            Movimiento previamente conciliado
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-red-600 dark:text-red-400">
                            {signedUnits(
                              recordDifference(record) ?? 0
                            )}{' '}
                            unidades
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              <Link2 className="h-3 w-3" />
                              Conciliado
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                toast('Movimiento conciliado', {
                                  description: `${record.resolution?.movementReference} · ${record.name}.`,
                                })
                              }
                              className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              Ver movimiento
                            </button>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            <p className="border-t border-gray-100 px-4 py-2 text-[9px] text-gray-500 dark:border-slate-800 dark:text-slate-400">
              El movimiento previamente conciliado no generó un nuevo ajuste de
              inventario.
            </p>
          </section>

          <section className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
              Información de cierre
            </h2>
            <div className="mt-3 grid gap-3 text-[10px] sm:grid-cols-2 xl:grid-cols-5">
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Aprobado por
                </p>
                <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                  {count.approval?.approvedBy ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Fecha de aprobación
                </p>
                <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                  {count.approval
                    ? formatDate(count.approval.approvedAt)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Fecha de finalización
                </p>
                <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                  {count.approval?.completedAt
                    ? formatDate(count.approval.completedAt)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Sincronización
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Completada
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Observaciones de aprobación
                </p>
                <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                  {count.approval?.observations || 'Sin observaciones.'}
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Observaciones
          </h2>
          <p className="mt-2 text-xs text-gray-600 dark:text-slate-300">
            {count.observations.trim() || 'Sin observaciones registradas.'}
          </p>
        </section>
        <section className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Historial de actividad
          </h2>
          <ul className="mt-2 space-y-2">
            {[...count.activity].reverse().map((entry) => (
              <li key={entry.id} className="flex gap-2 text-[10px]">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                <p className="text-gray-600 dark:text-slate-300">
                  <span className="font-medium text-gray-800 dark:text-slate-200">
                    {entry.title}
                  </span>{' '}
                  · {formatDate(entry.createdAt)} ·{' '}
                  <span className="text-gray-500 dark:text-slate-400">
                    {entry.description}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <CountStartDialog
        count={count}
        open={startOpen}
        onOpenChange={setStartOpen}
        onConfirm={handleStartConfirm}
      />

      <CountFinalizeDialog
        count={count}
        open={finalizeOpen}
        onOpenChange={setFinalizeOpen}
        onConfirm={handleFinalizeConfirm}
      />

      <RegisterFindingDialog
        count={count}
        location={selectedLocation}
        open={findingOpen}
        onOpenChange={setFindingOpen}
        onSubmit={handleFindingSubmit}
      />

      <ResolveDifferenceDialog
        count={count}
        location={selectedLocation}
        record={selectedRecord}
        open={resolveOpen}
        onOpenChange={(next) => {
          setResolveOpen(next);
          if (!next) {
            setResolveRecordId(null);
          }
        }}
        onSubmit={handleResolveSubmit}
      />

      <CountApprovalDialog
        count={count}
        open={approvalOpen}
        onOpenChange={setApprovalOpen}
        onConfirm={handleApproveConfirm}
      />

      <CountProcessingDialog
        count={count}
        open={processingOpen}
        onOpenChange={setProcessingOpen}
      />
    </div>
  );
}
