// frontend/src/features/warehouse/preparation/components/PreparationScanDialog.tsx

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import type { WarehouseLocationItem } from '@/features/warehouse/locations/types/warehouse-location.types';
import { cn } from '@/lib/utils';
import type {
  PreparationOrder,
  PreparationOrderItem,
} from '../types/preparation.types';
import type { PickingLocationBreakdownRow } from '../utils/preparation-activity';

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectorResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorConstructor;
  }
}

interface ScanMatch {
  item: PreparationOrderItem;
  matchReason: string;
  targetRow: PickingLocationBreakdownRow | null;
  pending: number;
  prepared: number;
  required: number;
}

interface PreparationScanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PreparationOrder;
  items: PreparationOrderItem[];
  locations: WarehouseLocationItem[];
  getLocationBreakdown: (item: PreparationOrderItem) => PickingLocationBreakdownRow[];
  saving: boolean;
  onConfirmUnits: (
    item: PreparationOrderItem,
    row: PickingLocationBreakdownRow,
    delta: number
  ) => Promise<void>;
  onLocateItem: (item: PreparationOrderItem) => void;
}

const DETECT_INTERVAL_MS = 180;
const SAME_CODE_DEBOUNCE_MS = 1500;
const SUPPORTED_FORMATS = [
  'qr_code',
  'code_128',
  'code_39',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
];

function createBarcodeDetector(): BarcodeDetectorLike | null {
  if (typeof window === 'undefined' || !window.BarcodeDetector) {
    return null;
  }
  try {
    return new window.BarcodeDetector({ formats: SUPPORTED_FORMATS });
  } catch {
    try {
      return new window.BarcodeDetector();
    } catch {
      return null;
    }
  }
}

export function PreparationScanDialog({
  open,
  onOpenChange,
  order,
  items,
  locations,
  getLocationBreakdown,
  saving,
  onConfirmUnits,
  onLocateItem,
}: PreparationScanDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const detectingRef = useRef(false);
  const lastReadRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });

  const [scannedCode, setScannedCode] = useState('');
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIndex, setDeviceIndex] = useState(0);
  const [scanFlash, setScanFlash] = useState(false);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const handleDetectedCode = useCallback((rawValue: string) => {
    const clean = rawValue.trim();
    if (!clean) return;

    const now = Date.now();
    if (
      lastReadRef.current.value.toUpperCase() === clean.toUpperCase() &&
      now - lastReadRef.current.at < SAME_CODE_DEBOUNCE_MS
    ) {
      return;
    }
    lastReadRef.current = { value: clean, at: now };

    setScannedCode(clean);
    setScanFlash(true);
    window.setTimeout(() => setScanFlash(false), 550);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setScannedCode('');
      setCameraError(null);
      setCameraEnabled(true);
      lastReadRef.current = { value: '', at: 0 };
      return;
    }

    if (!cameraEnabled) {
      stopCamera();
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          'Tu navegador no permite acceso a la cámara en este contexto. Usa HTTPS o localhost, o ingresa el código manualmente.'
        );
        setCameraActive(false);
        return;
      }

      try {
        stopCamera();
        const selectedDevice = videoDevices[deviceIndex];
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: selectedDevice?.deviceId
            ? { deviceId: { exact: selectedDevice.deviceId } }
            : { facingMode: { ideal: 'environment' } },
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraActive(true);

        if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const cameras = allDevices.filter((device) => device.kind === 'videoinput');
          if (!cancelled) {
            setVideoDevices(cameras);
          }
        }
      } catch (error) {
        if (cancelled) return;
        const name = error instanceof Error ? error.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Permiso de cámara denegado. Habilita el acceso en tu navegador o ingresa el código manualmente.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            'No se detectó ninguna cámara disponible en este dispositivo. Puedes escribir o escanear con lector USB.'
          );
        } else {
          setCameraError(
            'No se pudo iniciar la cámara. Verifica los permisos o ingresa el código manualmente.'
          );
        }
        setCameraActive(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraEnabled, deviceIndex, open, stopCamera]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || !cameraActive) {
      return;
    }

    if (!detectorRef.current) {
      detectorRef.current = createBarcodeDetector();
    }

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || detectingRef.current) {
        return;
      }

      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) {
        return;
      }

      detectingRef.current = true;

      const run = async () => {
        try {
          if (detectorRef.current) {
            const results = await detectorRef.current.detect(video);
            const first = results.find((entry) => Boolean(entry.rawValue?.trim()));
            if (first?.rawValue) {
              handleDetectedCode(first.rawValue);
              return;
            }
          }

          const canvas = canvasRef.current;
          if (!canvas) return;
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const qr = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (qr?.data) {
            handleDetectedCode(qr.data);
          }
        } catch {
          // ignore transient detection frame errors
        } finally {
          detectingRef.current = false;
        }
      };

      void run();
    }, DETECT_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      detectingRef.current = false;
    };
  }, [cameraActive, handleDetectedCode, open]);

  const queryRaw = scannedCode.trim();
  const queryUpper = queryRaw.toUpperCase();
  const orderWhUpper = (order.warehouseCode ?? '').trim().toUpperCase();

  const knownScannedLocation = useMemo(() => {
    if (!queryUpper) return null;
    return (
      locations.find((loc) => {
        const locCode = loc.code.trim().toUpperCase();
        const combined = `${loc.warehouseCode.trim().toUpperCase()}-${locCode}`;
        return locCode === queryUpper || combined === queryUpper;
      }) ?? null
    );
  }, [locations, queryUpper]);

  const scanMatches = useMemo<ScanMatch[]>(() => {
    if (!queryUpper) return [];

    const exactMatches: ScanMatch[] = [];
    for (const item of items) {
      const rows = getLocationBreakdown(item);
      const required = Math.max(0, Math.trunc(item.authorizedQuantity));
      const prepared = Math.max(0, Math.trunc(item.preparedQuantity ?? 0));
      const pending = Math.max(0, required - prepared);
      const defaultRow = rows.find((row) => row.pending > 0) ?? rows[0] ?? null;

      if (item.variantSku.trim().toUpperCase() === queryUpper) {
        exactMatches.push({
          item,
          matchReason: 'Coincidencia por SKU de variante',
          targetRow: defaultRow,
          pending,
          prepared,
          required,
        });
        continue;
      }

      if (item.productId && item.productId.trim().toUpperCase() === queryUpper) {
        exactMatches.push({
          item,
          matchReason: 'Coincidencia por QR de producto',
          targetRow: defaultRow,
          pending,
          prepared,
          required,
        });
        continue;
      }

      if (item.variantId && item.variantId.trim().toUpperCase() === queryUpper) {
        exactMatches.push({
          item,
          matchReason: 'Coincidencia por ID de variante',
          targetRow: defaultRow,
          pending,
          prepared,
          required,
        });
        continue;
      }

      if (item.productSku && item.productSku.trim().toUpperCase() === queryUpper) {
        exactMatches.push({
          item,
          matchReason: 'Coincidencia por SKU de producto',
          targetRow: defaultRow,
          pending,
          prepared,
          required,
        });
        continue;
      }

      const locMatch = rows.find((row) => {
        if (!row.isRealLocation) return false;
        const rowCode = row.code.trim().toUpperCase();
        if (rowCode === queryUpper) return true;
        if (orderWhUpper && `${orderWhUpper}-${rowCode}` === queryUpper) return true;
        const knownLoc = locations.find((loc) => loc.id === row.locationId);
        if (knownLoc) {
          const whCode = knownLoc.warehouseCode.trim().toUpperCase();
          if (`${whCode}-${rowCode}` === queryUpper) return true;
        }
        return false;
      });

      if (locMatch) {
        exactMatches.push({
          item,
          matchReason: `Coincidencia por ubicación ${locMatch.code}`,
          targetRow: locMatch.pending > 0 ? locMatch : defaultRow,
          pending,
          prepared,
          required,
        });
      }
    }

    if (exactMatches.length > 0) {
      return exactMatches;
    }

    if (queryRaw.length >= 2) {
      const partialMatches: ScanMatch[] = [];
      const queryLower = queryRaw.toLowerCase();
      for (const item of items) {
        const matchesName = item.productName.toLowerCase().includes(queryLower);
        const matchesSku = item.variantSku.toLowerCase().includes(queryLower);
        if (!matchesName && !matchesSku) continue;

        const rows = getLocationBreakdown(item);
        const required = Math.max(0, Math.trunc(item.authorizedQuantity));
        const prepared = Math.max(0, Math.trunc(item.preparedQuantity ?? 0));
        const pending = Math.max(0, required - prepared);
        const defaultRow = rows.find((row) => row.pending > 0) ?? rows[0] ?? null;

        partialMatches.push({
          item,
          matchReason: 'Coincidencia parcial',
          targetRow: defaultRow,
          pending,
          prepared,
          required,
        });
      }
      return partialMatches;
    }

    return [];
  }, [getLocationBreakdown, items, locations, orderWhUpper, queryRaw.length, queryUpper]);

  const clearCode = () => {
    setScannedCode('');
    lastReadRef.current = { value: '', at: 0 };
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ScanBarcode className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            Escanear código
          </DialogTitle>
          <DialogDescription className="text-xs">
            Apunta la cámara al código QR o de barras del producto o ubicación para buscarlo en la orden {order.code}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Camera viewport */}
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-950">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={cn(
                'h-full w-full object-cover transition-opacity duration-200',
                cameraActive ? 'opacity-100' : 'opacity-0'
              )}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Scanning frame overlay */}
            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={cn(
                    'relative h-36 w-52 rounded-xl border-2 transition-colors duration-200',
                    scanFlash
                      ? 'border-emerald-400 bg-emerald-400/15'
                      : 'border-white/50'
                  )}
                >
                  <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-lg border-l-4 border-t-4 border-blue-400" />
                  <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-lg border-r-4 border-t-4 border-blue-400" />
                  <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-4 border-l-4 border-blue-400" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-lg border-b-4 border-r-4 border-blue-400" />
                </div>
              </div>
            )}

            {/* Status pill */}
            <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  cameraActive
                    ? scanFlash
                      ? 'bg-emerald-400'
                      : 'animate-pulse bg-blue-400'
                    : 'bg-amber-400'
                )}
              />
              {cameraActive
                ? scanFlash
                  ? 'Código detectado'
                  : 'Cámara activa · Apunta al QR o código'
                : cameraError
                  ? 'Cámara no disponible'
                  : 'Cámara en pausa'}
            </div>

            {/* Camera controls */}
            <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
              {videoDevices.length > 1 && cameraActive && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setDeviceIndex((index) => (index + 1) % videoDevices.length)
                  }
                  className="h-7 gap-1 bg-slate-900/75 px-2.5 text-[11px] text-white hover:bg-slate-800"
                >
                  <RefreshCw className="h-3 w-3" />
                  Cambiar cámara
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setCameraEnabled((prev) => !prev)}
                className="h-7 gap-1 bg-slate-900/75 px-2.5 text-[11px] text-white hover:bg-slate-800"
              >
                {cameraEnabled ? (
                  <>
                    <CameraOff className="h-3 w-3" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Camera className="h-3 w-3" />
                    Activar cámara
                  </>
                )}
              </Button>
            </div>

            {/* Error or paused placeholder */}
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-xs text-slate-300">
                <CameraOff className="h-7 w-7 text-slate-500" />
                <p className="max-w-xs leading-relaxed">
                  {cameraError ?? 'La cámara está pausada. Actívala para escanear o escribe el código abajo.'}
                </p>
              </div>
            )}
          </div>

          {/* Scanned code field */}
          <div className="space-y-1.5">
            <Label htmlFor="scanned-code-input" className="text-xs font-medium text-gray-700 dark:text-slate-300">
              Código escaneado
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="scanned-code-input"
                value={scannedCode}
                onChange={(event) => setScannedCode(event.target.value)}
                placeholder="Apunta la cámara o escribe el SKU / ID / ubicación..."
                className="h-10 pl-9 pr-9 font-mono text-sm"
              />
              {scannedCode && (
                <button
                  type="button"
                  onClick={clearCode}
                  aria-label="Limpiar código"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Live lookup results */}
          {queryRaw && (
            <div className="space-y-2">
              {scanMatches.length > 0 ? (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                  {scanMatches.map((match) => {
                    const key = match.item.id ?? match.item.itemId;
                    const canIncrement =
                      !saving && match.pending > 0 && Boolean(match.targetRow);
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <ProductThumbnail
                              src={match.item.imageUrl}
                              alt={match.item.productName}
                              size="sm"
                              className="rounded-lg border border-emerald-200 bg-white dark:border-emerald-500/30"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <p className="truncate text-xs font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                                  {match.item.productName}
                                </p>
                              </div>
                              <p className="mt-0.5 font-mono text-[11px] text-gray-600 dark:text-slate-300">
                                SKU: {match.item.variantSku || 'Sin SKU'}
                                {match.targetRow?.isRealLocation
                                  ? ` · ${match.targetRow.code}`
                                  : ''}
                              </p>
                              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                                {match.matchReason} · Preparado:{' '}
                                <span className="font-semibold text-gray-800 dark:text-slate-200">
                                  {match.prepared}/{match.required} uds.
                                </span>{' '}
                                · Pendiente:{' '}
                                <span
                                  className={cn(
                                    'font-semibold',
                                    match.pending > 0
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  )}
                                >
                                  {match.pending} uds.
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onLocateItem(match.item)}
                            className="h-8 text-xs"
                          >
                            Ver en la lista
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!canIncrement}
                            onClick={() => {
                              if (match.targetRow) {
                                void onConfirmUnits(match.item, match.targetRow, 1);
                              }
                            }}
                            className="h-8 gap-1 bg-blue-600 text-xs text-white hover:bg-blue-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {match.pending === 0 ? 'Completado' : '+1 unidad'}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      Código leído: <span className="font-mono font-semibold">{queryRaw}</span>
                    </p>
                    <p className="text-[11px] opacity-90">
                      {knownScannedLocation ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          Ubicación detectada: {knownScannedLocation.warehouseCode} ·{' '}
                          {knownScannedLocation.code}, pero no tiene productos pendientes en esta orden.
                        </span>
                      ) : (
                        'Este código no corresponde a ningún producto ni ubicación de esta orden.'
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
