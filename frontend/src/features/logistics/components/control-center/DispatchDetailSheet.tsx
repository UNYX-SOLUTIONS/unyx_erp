// frontend/src/features/logistics/components/control-center/DispatchDetailSheet.tsx

'use client';

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Eye,
  FileText,
  History,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Truck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { useControlCenterStore } from '../../stores/control-center-store';
import type {
  Dispatch,
  DispatchDeliveryEvidencePhoto,
  LogisticsProfile,
} from '../../types/logistics.types';
import {
  addMinutesToTime,
  formatLongDate,
  startTimeOf,
} from '../../utils/logistics-format';
import { displayDispatchStatus } from '../../utils/logistics-profile';
import { DispatchStatusBadge } from './DispatchStatusBadge';

interface Props {
  dispatch: Dispatch | null;
  profile: LogisticsProfile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReprogram?: (dispatch: Dispatch) => void;
  onViewRoute?: (dispatch: Dispatch) => void;
  onConfirmDelivery?: (dispatch: Dispatch) => void;
  onReportIncident?: (dispatch: Dispatch) => void;
}

const ACTIVITY_DOT: Record<string, string> = {
  neutral: 'bg-gray-400',
  info: 'bg-blue-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
};

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

function zoneCityLabel(dispatch: Dispatch): string {
  return `${dispatch.zone}, ${dispatch.warehouseCity}`;
}

function timeWindowLabel(timeWindow: string | null): string {
  if (!timeWindow) {
    return 'Por definir';
  }
  return timeWindow.replace('-', '–');
}

const TRACKING_STEPS = [
  { status: 'SCHEDULED', label: 'Programado' },
  { status: 'TO_PICK', label: 'Por recoger' },
  { status: 'IN_ROUTE', label: 'En ruta' },
  { status: 'DELIVERED', label: 'Entregado' },
] as const;

export function DispatchDetailSheet({
  dispatch,
  profile,
  open,
  onOpenChange,
  onReprogram,
  onViewRoute,
  onConfirmDelivery,
  onReportIncident,
}: Props) {
  const router = useRouter();
  const routes = useControlCenterStore((state) => state.routes);
  const markReadyForPickup = useControlCenterStore(
    (state) => state.markReadyForPickup
  );
  const confirmPickupHandover = useControlCenterStore(
    (state) => state.confirmPickupHandover
  );
  const confirmPickup = useControlCenterStore((state) => state.confirmPickup);

  const [showActivity, setShowActivity] = useState(false);
  const [receivedIds, setReceivedIds] = useState<string[]>([]);
  const [receptionNotes, setReceptionNotes] = useState('');
  const [receptionPhotos, setReceptionPhotos] = useState<
    DispatchDeliveryEvidencePhoto[]
  >([]);
  const [receptionConfirmed, setReceptionConfirmed] = useState(false);
  const [handoffAnimating, setHandoffAnimating] = useState(false);
  const receptionFileInputRef = useRef<HTMLInputElement | null>(null);
  const canSchedule = profile === 'warehouse';
  const isTransport = profile === 'transport';

  useEffect(() => {
    setShowActivity(false);
    setReceivedIds(
      dispatch?.status === 'HANDED_OVER'
        ? dispatch.products.map((product) => product.id)
        : []
    );
    setReceptionNotes('');
    setReceptionPhotos([]);
    setReceptionConfirmed(false);
    setHandoffAnimating(false);
  }, [dispatch?.id, dispatch?.products, dispatch?.status]);

  useEffect(() => {
    if (!handoffAnimating) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setHandoffAnimating(false);
    }, 1500);
    return () => window.clearTimeout(timeout);
  }, [handoffAnimating]);

  const handleReceptionPhotosSelected = (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }
    const slots = Math.max(0, 4 - receptionPhotos.length);
    const selected = Array.from(files)
      .filter((file) => file.type.startsWith('image/'))
      .slice(0, slots);
    if (selected.length === 0) {
      toast('Evidencias fotográficas', {
        description: 'Puedes adjuntar hasta 4 fotografías como evidencia.',
      });
      return;
    }
    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    for (const file of selected) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl =
          typeof reader.result === 'string' ? reader.result : null;
        setReceptionPhotos((current) =>
          current.length >= 4
            ? current
            : [
                ...current,
                {
                  id: `${Date.now()}-${Math.random()
                    .toString(36)
                    .slice(2, 8)}`,
                  label: file.name,
                  time: timeLabel,
                  dataUrl,
                },
              ]
        );
      };
      reader.readAsDataURL(file);
    }
  };

  const removeReceptionPhoto = (photoId: string) => {
    setReceptionPhotos((current) =>
      current.filter((photo) => photo.id !== photoId)
    );
  };

  const route = dispatch?.routeId
    ? routes.find((candidate) => candidate.id === dispatch.routeId) ?? null
    : null;

  const totalUnits =
    dispatch?.products.reduce((sum, product) => sum + product.quantity, 0) ??
    0;
  const receivedTotal =
    dispatch?.products
      .filter((product) => receivedIds.includes(product.id))
      .reduce((sum, product) => sum + product.quantity, 0) ?? 0;

  const deliveredConfirmation = dispatch
    ? dispatch.deliveryConfirmation ?? {
        deliveredAt: addMinutesToTime(
          startTimeOf(dispatch.timeWindow),
          18
        ),
        deliveredUnits: dispatch.units,
        receivedBy: dispatch.clientName,
        deliveredBy: dispatch.teamName ?? 'Sin asignar',
        evidence: {
          photoCount: 2,
          signer: dispatch.clientName,
          signedAt: addMinutesToTime(
            startTimeOf(dispatch.timeWindow),
            18
          ),
        },
      }
    : null;

  const incidentInfo = dispatch
    ? dispatch.incidentInfo ?? {
        type: 'Cliente no disponible',
        date: dispatch.date.split('-').reverse().join('/'),
        time: addMinutesToTime(startTimeOf(dispatch.timeWindow), 15),
        reportedBy: dispatch.teamName ?? 'Sin asignar',
        observation:
          'No fue posible contactar al cliente al llegar al destino.',
        deliveredUnits: 0,
        affectedUnits: dispatch.units,
        custodyUnits: dispatch.units,
        resolutionStatus: 'PENDING' as const,
        evidence: [
          {
            id: `${dispatch.id}-incident-evidence`,
            label: 'Puerta cerrada',
            time: addMinutesToTime(startTimeOf(dispatch.timeWindow), 15),
          },
        ],
      }
    : null;

  const shownStatus = dispatch
    ? displayDispatchStatus(dispatch.status, profile)
    : null;
  const isReception =
    dispatch?.status === 'HANDED_OVER' && isTransport;
  const canConfirmReception =
    Boolean(dispatch) &&
    receivedTotal >= totalUnits &&
    receptionPhotos.length > 0 &&
    receptionConfirmed;

  const handleHandoverToTransport = () => {
    if (!dispatch) {
      return;
    }
    confirmPickupHandover(dispatch.id);
    setHandoffAnimating(true);
    toast.success('Orden entregada al transporte.', {
      description:
        'El transportista deberá confirmar la recepción con evidencias fotográficas.',
    });
  };

  const handleConfirmReception = () => {
    if (!dispatch) {
      return;
    }
    if (receivedTotal < totalUnits) {
      toast.warning(
        'Marca todos los productos recibidos antes de confirmar la recepción.'
      );
      return;
    }
    if (receptionPhotos.length === 0) {
      toast.warning(
        'Adjunta al menos una fotografía como evidencia de la recepción.'
      );
      return;
    }
    if (!receptionConfirmed) {
      toast.warning(
        'Marca la confirmación de recepción exitosa de la orden.'
      );
      return;
    }
    confirmPickup(dispatch.id, {
      notes: receptionNotes,
      photos: receptionPhotos,
    });
    toast.success('Recepción confirmada. La orden continúa en ruta.');
  };

  const renderTrackingStepper = (current: Dispatch) => {
    const stepStatus = displayDispatchStatus(current.status, profile);
    const currentIndex =
      stepStatus === 'SCHEDULED'
        ? 0
        : stepStatus === 'TO_PICK'
          ? 1
          : stepStatus === 'IN_ROUTE' || stepStatus === 'INCIDENT'
            ? 2
            : 3;
    return (
      <div
        className="flex items-start justify-between gap-1 border-b border-gray-100 py-4 dark:border-slate-800"
        aria-label="Progreso del despacho"
      >
        {TRACKING_STEPS.map((step, index) => {
          const done =
            index < currentIndex || stepStatus === 'DELIVERED';
          const active =
            index === currentIndex && stepStatus !== 'DELIVERED';
          const incidentStep =
            current.status === 'INCIDENT' && index === 2;
          return (
            <Fragment key={step.status}>
              {index > 0 && (
                <span
                  className={cn(
                    'mt-3 h-0.5 min-w-3 flex-1 rounded',
                    done || active
                      ? 'bg-blue-500'
                      : 'bg-gray-200 dark:bg-slate-700'
                  )}
                />
              )}
              <div className="flex min-w-0 flex-col items-center gap-1.5">
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                    done
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : active
                        ? incidentStep
                          ? 'border-red-500 bg-red-500 text-white'
                          : 'border-blue-600 bg-white text-blue-600 dark:bg-slate-900'
                        : 'border-gray-200 bg-white text-gray-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500'
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={cn(
                    'whitespace-nowrap text-xs font-medium',
                    active
                      ? incidentStep
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-blue-600 dark:text-blue-400'
                      : done
                        ? 'text-gray-700 dark:text-slate-300'
                        : 'text-gray-400 dark:text-slate-500'
                  )}
                >
                  {incidentStep ? 'Incidencia' : step.label}
                </span>
              </div>
            </Fragment>
          );
        })}
      </div>
    );
  };

  const renderClient = (current: Dispatch) => (
    <section className="border-b border-gray-100 py-4 dark:border-slate-800">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel>Información del cliente</SectionLabel>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              toast('Llamar al cliente', {
                description: `${current.clientName} · ${current.phone}`,
              })
            }
            aria-label="Llamar al cliente"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <Phone className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() =>
              toast('WhatsApp', {
                description: `Abrir conversación con ${current.clientName}`,
              })
            }
            aria-label="Abrir WhatsApp"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50/60 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          >
            <MessageCircle className="h-3 w-3" />
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
        {current.clientName}
      </p>
      <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
        Teléfono: {current.phone}
      </p>
    </section>
  );

  const renderLocation = (current: Dispatch) => (
    <section className="border-b border-gray-100 py-4 dark:border-slate-800">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionLabel>Ubicación de entrega</SectionLabel>
          <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
            {zoneCityLabel(current)}
          </p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
            {current.addressLine}
          </p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
            Referencia: {current.addressReference}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            toast('Ubicación de entrega', {
              description: current.addressLine,
            })
          }
          aria-label="Ver ubicación"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <MapPin className="h-3 w-3" />
        </button>
      </div>
    </section>
  );

  const renderProgramming = (current: Dispatch, showArrival: boolean) => (
    <section className="border-b border-gray-100 py-4 dark:border-slate-800">
      <SectionLabel>Programación de entrega</SectionLabel>
      <p className="mt-2 text-xs text-gray-600 dark:text-slate-300">
        Fecha:{' '}
        <span className="font-medium text-gray-800 dark:text-slate-200">
          {formatLongDate(current.date)}
        </span>
      </p>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Horario previsto
          </p>
          <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
            {timeWindowLabel(current.timeWindow)}
          </p>
        </div>
        {showArrival && (
          <div>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Llegada estimada
            </p>
            <p className="mt-0.5 text-sm font-semibold text-blue-600 dark:text-blue-400">
              {current.estimatedArrival ?? '—'}
            </p>
          </div>
        )}
      </div>
    </section>
  );

  const renderProducts = (
    current: Dispatch,
    label: string,
    rightFormatter: (quantity: number) => string,
    footerRight: string
  ) => (
    <section className="border-b border-gray-100 py-4 dark:border-slate-800">
      <SectionLabel>{label}</SectionLabel>
      <div className="mt-2 divide-y divide-gray-100 dark:divide-slate-800">
        {current.products.map((product) => (
          <div key={product.id} className="flex items-center gap-2.5 py-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
              <Package className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                {product.name}
              </p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                {product.sku}
              </p>
            </div>
            <span className="text-xs font-medium text-gray-700 dark:text-slate-300">
              {rightFormatter(product.quantity)}
            </span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-slate-400">
        <span>
          {current.products.length}{' '}
          {current.products.length === 1 ? 'variante' : 'variantes'}
        </span>
        <span>{footerRight}</span>
      </div>
    </section>
  );

  const renderTeam = (current: Dispatch) => (
    <section className="border-b border-gray-100 py-4 dark:border-slate-800">
      <SectionLabel>Equipo de entrega</SectionLabel>
      <div className="mt-2 flex items-start gap-2">
        <Truck className="mt-0.5 h-3.5 w-3.5 text-gray-400" />
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            {current.teamName
              ? `${current.teamName} · ${current.vehicleName}`
              : 'Sin asignar'}
          </p>
          {route && (
            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
              {route.name} — {route.code}
            </p>
          )}
        </div>
      </div>
    </section>
  );

  const renderDocuments = (
    current: Dispatch,
    title: string,
    fullLabels: boolean
  ) => (
    <section className="border-b border-gray-100 py-4 dark:border-slate-800">
      <SectionLabel>{title}</SectionLabel>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        {current.documents.map((document) => {
          const Icon = document.id === 'order' ? ClipboardList : FileText;
          const label =
            fullLabels && document.id === 'order'
              ? `Pedido ${current.orderNumber}`
              : fullLabels && document.id === 'op'
                ? `Orden de preparación ${current.orderCode}`
                : fullLabels && document.id === 'guide'
                  ? 'Guía de remisión'
                  : document.id === 'guide'
                    ? 'Guía de remisión'
                    : document.id === 'order'
                      ? 'Ver pedido'
                      : 'Ver orden OP';
          return (
            <button
              key={document.id}
              type="button"
              onClick={() =>
                toast(label, {
                  description: `${current.code} · ${label}`,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              <Icon className="h-3 w-3" />
              {label}
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        {dispatch && (
          <>
            {handoffAnimating && (
              <div className="pointer-events-none absolute inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-white/90 backdrop-blur-sm dark:bg-slate-950/90">
                <div className="relative flex h-20 w-20 items-center justify-center">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/40" />
                  <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg">
                    <Truck className="h-8 w-8" />
                  </span>
                </div>
                <div className="px-6 text-center">
                  <p className="text-base font-semibold text-gray-900 dark:text-slate-100">
                    Orden entregada al transporte
                  </p>
                  <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
                    El transportista confirmará la recepción de la mercadería.
                  </p>
                </div>
              </div>
            )}
            <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2 pr-6">
                <SheetTitle className="text-xl">{dispatch.code}</SheetTitle>
                <DispatchStatusBadge status={shownStatus ?? dispatch.status} />
              </div>
              <SheetDescription className="text-xs">
                {dispatch.orderNumber} · {dispatch.orderCode}
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-5">
              {dispatch.status !== 'TO_SCHEDULE' &&
                renderTrackingStepper(dispatch)}
              {renderClient(dispatch)}
              {renderLocation(dispatch)}

              {/* PROGRAMADO */}
              {dispatch.status === 'SCHEDULED' && (
                <>
                  {renderProgramming(dispatch, false)}
                  {renderProducts(
                    dispatch,
                    'Productos a entregar',
                    (quantity) => `${quantity} unidades`,
                    `${totalUnits} unidades`
                  )}
                  {renderTeam(dispatch)}
                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <SectionLabel>Estado de preparación</SectionLabel>
                    <p className="mt-2 text-sm font-semibold text-emerald-600 dark:text-emerald-300">
                      Listo para despacho
                    </p>
                    <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                      {dispatch.units} de {dispatch.units} unidades preparadas
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                      Bodega {dispatch.warehouseCity} —{' '}
                      {dispatch.warehouseCode}
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      Mercadería pendiente de retiro
                    </p>
                  </section>
                  {renderDocuments(dispatch, 'Documentos', true)}
                </>
              )}

              {/* POR RECOGER · DETALLE */}
              {(dispatch.status === 'TO_PICK' ||
                (dispatch.status === 'HANDED_OVER' && !isReception)) &&
                !isReception && (
                <>
                  {renderProgramming(dispatch, false)}
                  {renderProducts(
                    dispatch,
                    'Productos a entregar',
                    (quantity) =>
                      `${quantity} de ${quantity} unidades verificadas`,
                    `Total verificado: ${totalUnits} de ${totalUnits} unidades`
                  )}
                  {renderTeam(dispatch)}
                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <SectionLabel>Retiro de mercadería</SectionLabel>
                    <div className="mt-2 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-gray-500 dark:text-slate-400">
                          Equipo autorizado
                        </span>
                        <span className="text-right font-medium text-gray-800 dark:text-slate-200">
                          {dispatch.teamName
                            ? `${dispatch.teamName} — ${dispatch.vehicleName}`
                            : 'Sin asignar'}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-gray-500 dark:text-slate-400">
                          Bodega de origen
                        </span>
                        <span className="text-right font-medium text-gray-800 dark:text-slate-200">
                          {dispatch.warehouseCity} —{' '}
                          {dispatch.warehouseCode}
                        </span>
                      </div>
                      <p className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Orden de preparación completada
                      </p>
                      <p className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Verificación de productos completada
                      </p>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-gray-500 dark:text-slate-400">
                          Guía de remisión:
                        </span>
                        <span className="text-right font-medium text-gray-800 dark:text-slate-200">
                          Disponible para consulta
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-gray-500 dark:text-slate-400">
                          Estado del retiro:
                        </span>
                        <span
                          className={cn(
                            'text-right font-medium',
                            dispatch.status === 'HANDED_OVER'
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : 'text-amber-600 dark:text-amber-300'
                          )}
                        >
                          {dispatch.status === 'HANDED_OVER'
                            ? 'Entregado al transportista — pendiente de recepción'
                            : 'Pendiente de entrega al transportista'}
                        </span>
                      </div>
                    </div>
                  </section>
                  {renderDocuments(dispatch, 'Documentos relacionados', true)}
                </>
              )}

              {/* POR RECOGER · RECEPCIÓN DE MERCADERÍA */}
              {isReception && (
                <>
                  {renderProgramming(dispatch, false)}
                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <SectionLabel>Recepción de mercadería</SectionLabel>
                    <div className="mt-2 divide-y divide-gray-100 dark:divide-slate-800">
                      {dispatch.products.map((product) => {
                        const checked = receivedIds.includes(product.id);
                        return (
                          <label
                            key={product.id}
                            className="flex cursor-pointer items-center gap-2.5 py-2.5"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setReceivedIds((current) =>
                                  current.includes(product.id)
                                    ? current.filter(
                                        (id) => id !== product.id
                                      )
                                    : [...current, product.id]
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-gray-300 accent-blue-600"
                            />
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                              <Package className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                                {product.name}
                              </p>
                              <p className="text-xs text-gray-500 dark:text-slate-400">
                                {product.sku}
                              </p>
                            </div>
                            <span className="text-xs font-medium text-gray-700 dark:text-slate-300">
                              {product.quantity} unidades
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500 dark:text-slate-400">
                      <span>Total esperado: {dispatch.units} unidades</span>
                      <span>Total recibido: {receivedTotal} unidades</span>
                    </div>
                    <p className="mt-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-xs text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                      <strong className="font-semibold">
                        Responsable de Bodega: entrega confirmada
                      </strong>{' '}
                      · Transportista: recepción pendiente de confirmación
                    </p>
                    <textarea
                      value={receptionNotes}
                      onChange={(event) =>
                        setReceptionNotes(event.target.value)
                      }
                      rows={1}
                      placeholder="Observaciones de recepción (opcional)..."
                      className="mt-2 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />

                    <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2.5 text-xs text-gray-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={receptionConfirmed}
                        onChange={(event) =>
                          setReceptionConfirmed(event.target.checked)
                        }
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-blue-600"
                      />
                      <span>
                        <span className="block font-semibold text-gray-900 dark:text-slate-100">
                          Confirmo recepción exitosa de la orden
                        </span>
                        <span className="mt-0.5 block text-gray-500 dark:text-slate-400">
                          El transportista confirma que recibió la mercadería y
                          que las cantidades son correctas.
                        </span>
                      </span>
                    </label>

                    <div className="mt-3 border-t border-gray-100 pt-3 dark:border-slate-800">
                      <p className="text-xs font-medium text-gray-700 dark:text-slate-300">
                        Evidencias fotográficas{' '}
                        <span className="text-red-500">*</span>
                      </p>
                      <input
                        ref={receptionFileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(event) => {
                          handleReceptionPhotosSelected(event.target.files);
                          event.target.value = '';
                        }}
                      />
                      <div className="mt-2 flex flex-wrap gap-2">
                        {receptionPhotos.map((photo) => (
                          <div
                            key={photo.id}
                            className="relative h-16 w-16 overflow-hidden rounded-md border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800"
                          >
                            {photo.dataUrl ? (
                              <img
                                src={photo.dataUrl}
                                alt={photo.label}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-gray-400">
                                <Camera className="h-5 w-5" />
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                removeReceptionPhoto(photo.id)
                              }
                              aria-label="Quitar fotografía"
                              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                        {receptionPhotos.length < 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              receptionFileInputRef.current?.click()
                            }
                            className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-gray-300 text-gray-400 transition-colors hover:border-blue-400 hover:text-blue-500 dark:border-slate-600 dark:hover:border-blue-400"
                          >
                            <Camera className="h-4 w-4" />
                            <span className="text-[11px]">Adjuntar</span>
                          </button>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">
                        {receptionPhotos.length === 0
                          ? 'Adjunta al menos una fotografía como evidencia de la recepción (máx. 4).'
                          : `${receptionPhotos.length} de 4 fotografías adjuntas.`}
                      </p>
                    </div>
                  </section>
                  {renderTeam(dispatch)}
                  {renderDocuments(dispatch, 'Documentos', false)}
                </>
              )}

              {/* EN RUTA */}
              {dispatch.status === 'IN_ROUTE' && (
                <>
                  {renderProgramming(dispatch, true)}
                  {renderProducts(
                    dispatch,
                    'Productos a entregar',
                    (quantity) => `${quantity} unidades`,
                    `${totalUnits} unidades`
                  )}
                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <SectionLabel>Retiro de bodega</SectionLabel>
                    <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>
                        {dispatch.units} unidades recibidas · Retiro de bodega
                        confirmado · Guía de remisión disponible
                      </span>
                    </p>
                    {dispatch.pickupReception && (
                      <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                        Recepción confirmada por{' '}
                        {dispatch.pickupReception.confirmedBy} ·{' '}
                        {dispatch.pickupReception.confirmedAt}
                        {dispatch.pickupReception.photos.length > 0
                          ? ` · ${dispatch.pickupReception.photos.length} evidencia${
                              dispatch.pickupReception.photos.length === 1
                                ? ''
                                : 's'
                            } fotográfica${
                              dispatch.pickupReception.photos.length === 1
                                ? ''
                                : 's'
                            }`
                          : ''}
                      </p>
                    )}
                  </section>
                  {renderTeam(dispatch)}
                  {renderDocuments(dispatch, 'Documentos', false)}
                </>
              )}

              {/* ENTREGADO */}
              {dispatch.status === 'DELIVERED' && deliveredConfirmation && (
                <>
                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <SectionLabel>Confirmación de entrega</SectionLabel>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Fecha de entrega
                        </p>
                        <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                          {formatLongDate(dispatch.date)}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Horario originalmente previsto
                        </p>
                        <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                          {timeWindowLabel(dispatch.timeWindow)}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Hora real de entrega
                        </p>
                        <p className="mt-0.5 font-medium text-blue-600 dark:text-blue-400">
                          {deliveredConfirmation.deliveredAt}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Unidades entregadas
                        </p>
                        <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                          {deliveredConfirmation.deliveredUnits} de{' '}
                          {dispatch.units}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Recibido por
                        </p>
                        <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                          {deliveredConfirmation.receivedBy}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 dark:text-slate-500">
                          Responsable de entrega
                        </p>
                        <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                          {deliveredConfirmation.deliveredBy}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Resultado: entrega completada
                    </p>
                  </section>

                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <SectionLabel>Evidencias</SectionLabel>
                      <button
                        type="button"
                        onClick={() =>
                          toast('Evidencias de entrega', {
                            description: `${deliveredConfirmation.evidence.photoCount} fotografías y firma del receptor.`,
                          })
                        }
                        className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Consultar evidencias
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      {Array.from({
                        length: Math.max(
                          deliveredConfirmation.evidence.photoCount,
                          deliveredConfirmation.evidence.photos?.length ?? 0
                        ),
                      }).map((_, index) => {
                        const photo =
                          deliveredConfirmation.evidence.photos?.[index] ?? null;
                        return (
                          <span
                            key={photo?.id ?? index}
                            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-100 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500"
                          >
                            {photo?.dataUrl ? (
                              <img
                                src={photo.dataUrl}
                                alt={photo.label}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Camera className="h-4 w-4" />
                            )}
                          </span>
                        );
                      })}
                      <div className="min-w-0 flex-1 rounded-md border border-gray-200 px-2.5 py-1.5 dark:border-slate-700">
                        <p className="text-xs text-gray-400 dark:text-slate-500">
                          Firma del receptor
                        </p>
                        <p className="text-xs font-medium text-gray-800 dark:text-slate-200">
                          {deliveredConfirmation.evidence.signer} ·{' '}
                          {deliveredConfirmation.evidence.signedAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          toast('Firma del receptor', {
                            description: `${deliveredConfirmation.evidence.signer} · ${deliveredConfirmation.evidence.signedAt}`,
                          })
                        }
                        aria-label="Ver evidencia"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </section>

                  {renderProducts(
                    dispatch,
                    'Productos entregados',
                    (quantity) => `${quantity} unidades`,
                    `${totalUnits} unidades`
                  )}
                  {renderTeam(dispatch)}
                  {renderDocuments(dispatch, 'Documentos relacionados', false)}
                </>
              )}

              {/* INCIDENCIA */}
              {dispatch.status === 'INCIDENT' && incidentInfo && (
                <>
                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <SectionLabel>Incidencia registrada</SectionLabel>
                    <div className="mt-2 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-gray-600 dark:text-slate-300">
                          <span className="text-gray-400 dark:text-slate-500">
                            Tipo:
                          </span>{' '}
                          {incidentInfo.type}
                        </span>
                        <span className="text-gray-600 dark:text-slate-300">
                          <span className="text-gray-400 dark:text-slate-500">
                            Fecha:
                          </span>{' '}
                          {incidentInfo.date}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-gray-600 dark:text-slate-300">
                          <span className="text-gray-400 dark:text-slate-500">
                            Hora:
                          </span>{' '}
                          {incidentInfo.time}
                        </span>
                        <span className="text-gray-600 dark:text-slate-300">
                          <span className="text-gray-400 dark:text-slate-500">
                            Reportado por:
                          </span>{' '}
                          {incidentInfo.reportedBy}
                        </span>
                      </div>
                      <p className="text-gray-600 dark:text-slate-300">
                        <span className="text-gray-400 dark:text-slate-500">
                          Observación:
                        </span>{' '}
                        “{incidentInfo.observation}”
                      </p>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-gray-600 dark:text-slate-300">
                          <span className="text-gray-400 dark:text-slate-500">
                            Unidades entregadas:
                          </span>{' '}
                          {incidentInfo.deliveredUnits} de {dispatch.units}
                        </span>
                        <span className="text-gray-600 dark:text-slate-300">
                          <span className="text-gray-400 dark:text-slate-500">
                            Bajo custodia:
                          </span>{' '}
                          {incidentInfo.custodyUnits}
                        </span>
                      </div>
                      <p className="flex items-center gap-1.5 text-gray-600 dark:text-slate-300">
                        <span className="text-gray-400 dark:text-slate-500">
                          Estado de resolución:
                        </span>
                        <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                          {incidentInfo.resolutionStatus === 'PENDING'
                            ? 'Pendiente'
                            : incidentInfo.resolutionStatus === 'IN_REVIEW'
                              ? 'En revisión'
                              : 'Resuelta'}
                        </span>
                      </p>
                    </div>
                  </section>

                  <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                    <SectionLabel>Evidencias de la incidencia</SectionLabel>
                    <div className="mt-2 space-y-2">
                      {incidentInfo.evidence.map((evidence) => (
                        <div
                          key={evidence.id}
                          className="flex items-center gap-2.5 rounded-md border border-gray-200 px-2.5 py-2 dark:border-slate-700"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-100 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                            <Camera className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">
                              {evidence.label} · {evidence.time}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-slate-400">
                              Evidencia fotográfica
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {renderProducts(
                    dispatch,
                    'Productos a entregar',
                    (quantity) => `${quantity} unidades`,
                    `${totalUnits} unidades`
                  )}
                  {renderTeam(dispatch)}
                  {renderDocuments(dispatch, 'Documentos', false)}
                </>
              )}

              {/* POR PROGRAMAR (detalle previo) */}
              {dispatch.status === 'TO_SCHEDULE' && (
                <>
                  {renderProgramming(dispatch, false)}
                  {renderProducts(
                    dispatch,
                    'Productos a entregar',
                    (quantity) => `${quantity} unidades`,
                    `${totalUnits} unidades`
                  )}
                  {renderTeam(dispatch)}
                  {renderDocuments(dispatch, 'Documentos', true)}
                </>
              )}

              {/* Historial */}
              <section className="py-3">
                <button
                  type="button"
                  onClick={() => setShowActivity((value) => !value)}
                  className="flex w-full items-center justify-between gap-2 py-1 text-left"
                >
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-slate-300">
                    <History className="h-3.5 w-3.5 text-gray-400" />
                    Historial de actividad
                    <span className="text-xs font-normal text-gray-400 dark:text-slate-500">
                      · {dispatch.activity.length} eventos
                    </span>
                  </span>
                  {showActivity ? (
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                  )}
                </button>

                {showActivity && (
                  <ul className="mt-2 space-y-2.5">
                    {dispatch.activity.map((entry) => (
                      <li key={entry.id} className="flex gap-2">
                        <span
                          className={cn(
                            'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                            ACTIVITY_DOT[entry.tone] ?? 'bg-gray-400'
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-x-2">
                            <p className="text-xs font-medium text-gray-800 dark:text-slate-200">
                              {entry.title}
                            </p>
                            <span className="whitespace-nowrap text-xs text-gray-400 dark:text-slate-500">
                              {entry.at}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                            {entry.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Footer por estado y perfil */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
              {dispatch.status === 'TO_SCHEDULE' && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="h-9 text-sm"
                  >
                    Cerrar
                  </Button>
                  {canSchedule && (
                    <Button
                      size="sm"
                      onClick={() => onReprogram?.(dispatch)}
                      className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                    >
                      Programar entrega
                    </Button>
                  )}
                </>
              )}

              {dispatch.status === 'SCHEDULED' && (
                <>
                  {canSchedule ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onReprogram?.(dispatch)}
                        className="h-9 text-sm"
                      >
                        Reprogramar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onViewRoute?.(dispatch)}
                        className="h-9 text-sm"
                      >
                        Ver ruta
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          markReadyForPickup(dispatch.id);
                          toast.success(
                            'Despacho marcado como por recoger.'
                          );
                        }}
                        className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                      >
                        Marcar por recoger
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenChange(false)}
                      className="h-9 text-sm"
                    >
                      Cerrar
                    </Button>
                  )}
                </>
              )}

              {dispatch.status === 'TO_PICK' && (
                <>
                  {canSchedule ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          toast('Orden de preparación', {
                            description: `${dispatch.orderCode} · ${dispatch.orderNumber}`,
                          })
                        }
                        className="h-9 text-sm"
                      >
                        Ver orden de preparación
                      </Button>
                      <Button
                        size="sm"
                        onClick={handleHandoverToTransport}
                        className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                      >
                        Confirmar entrega al transportista
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenChange(false)}
                      className="h-9 text-sm"
                    >
                      Cerrar
                    </Button>
                  )}
                </>
              )}

              {dispatch.status === 'HANDED_OVER' && isTransport && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      toast('Diferencia en recepción', {
                        description:
                          'Selecciona los productos afectados antes de confirmar.',
                      })
                    }
                    className="h-9 text-sm"
                  >
                    Reportar diferencia
                  </Button>
                  <Button
                    size="sm"
                    disabled={!canConfirmReception}
                    onClick={handleConfirmReception}
                    title={
                      !canConfirmReception
                        ? 'Marca todos los productos, adjunta al menos una fotografía y confirma la recepción exitosa.'
                        : undefined
                    }
                    className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-100"
                  >
                    Confirmar recepción
                  </Button>
                </>
              )}

              {dispatch.status === 'HANDED_OVER' && !isTransport && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  className="h-9 text-sm"
                >
                  Cerrar
                </Button>
              )}

              {dispatch.status === 'IN_ROUTE' && (
                <>
                  {isTransport ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onReportIncident?.(dispatch)}
                        className="h-9 text-sm"
                      >
                        Reportar incidencia
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => onConfirmDelivery?.(dispatch)}
                        className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                      >
                        Confirmar entrega
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenChange(false)}
                      className="h-9 text-sm"
                    >
                      Cerrar
                    </Button>
                  )}
                </>
              )}

              {dispatch.status === 'DELIVERED' && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      toast('Comprobante de entrega', {
                        description: `${dispatch.code} · ${dispatch.orderNumber}`,
                      })
                    }
                    className="h-9 text-sm"
                  >
                    Ver comprobante de entrega
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                  >
                    Cerrar
                  </Button>
                </>
              )}

              {dispatch.status === 'INCIDENT' && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="h-9 text-sm"
                  >
                    Cerrar
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      router.push('/operations/logistics/incidents')
                    }
                    className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                  >
                    Gestionar incidencia
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
