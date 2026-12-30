'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Boxes,
  Check,
  ChevronDown,
  ExternalLink,
  Layers3,
  Loader2,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { WarehouseQrLabelDialog } from '@/features/warehouse/components/WarehouseQrLabelDialog';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useBoxTypesStore } from '../stores/box-types-store';
import { useLocationStore } from '../stores/location-store';
import type {
  BoxType,
  BoxTypeKind,
  LocationPackageItem,
  LocationProductLine,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';
import {
  getLocationDimensions,
  type RackMeta,
} from '../utils/rack-meta';
import {
  getLocationOccupancy,
  type ProductPackagingSummary,
} from '../utils/occupancy';

interface Props {
  location: WarehouseLocationItem | null;
  rackMeta?: RackMeta | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (location: WarehouseLocationItem) => void;
  onToggleStatus: (location: WarehouseLocationItem) => void;
  onShowQr: (location: WarehouseLocationItem) => void;
  onOpenFullPage: (location: WarehouseLocationItem) => void;
  onManageBoxTypes?: () => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC', {
  maximumFractionDigits: 2,
});

const KIND_LABEL: Record<BoxTypeKind, string> = {
  BOX: 'Caja',
  STACK: 'Grupo apilado',
  UNIT: 'Unidad',
};

function formatVolume(value: number): string {
  return numberFormatter.format(Number(value.toFixed(2)));
}

function boxTypesForProduct(
  boxTypes: BoxType[],
  product: LocationProductLine
): BoxType[] {
  return boxTypes.filter((boxType) => {
    if (product.variantId) {
      return boxType.variantId === product.variantId;
    }
    return Boolean(product.sku && boxType.variantSku === product.sku);
  });
}

function formatDimensions(lengthCm: number, widthCm: number, heightCm: number) {
  return `${lengthCm} × ${widthCm} × ${heightCm} cm`;
}

function PackageRow({
  pkg,
  confirming,
  deleting,
  onAskDelete,
  onConfirmDelete,
  onCancelDelete,
  onShowQr,
}: {
  pkg: LocationPackageItem;
  confirming: boolean;
  deleting: boolean;
  onAskDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  onShowQr: () => void;
}) {
  const isStack = pkg.kind === 'STACK';
  const isUnit = pkg.kind === 'UNIT';
  const swatch = pkg.boxTypeColor ?? (isStack ? '#a97f52' : isUnit ? '#8da2c0' : '#d6a36a');

  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
      <span
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-black/5"
        style={{ backgroundColor: `${swatch}22`, color: swatch }}
      >
        {isStack ? (
          <Layers3 className="h-4 w-4" />
        ) : isUnit ? (
          <Package className="h-4 w-4" />
        ) : (
          <Box className="h-4 w-4" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs font-semibold text-gray-800 dark:text-slate-100">
            {pkg.code}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onShowQr}
              className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
            >
              <QrCode className="h-3.5 w-3.5" />
              Ver QR
            </button>
            {confirming ? (
              <>
                <button
                  type="button"
                  onClick={onConfirmDelete}
                  disabled={deleting}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                  aria-label="Confirmar eliminación del empaque"
                >
                  {deleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onCancelDelete}
                  disabled={deleting}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  aria-label="Cancelar eliminación del empaque"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onAskDelete}
                className="flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                aria-label={`Eliminar empaque ${pkg.code}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
          {pkg.units} {pkg.units === 1 ? 'unidad' : 'unidades'}
          {isStack ? ' · Apilado sin embalaje' : ''}
          {isUnit ? ' · Sin embalaje' : ''}
        </p>
        <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
          {pkg.boxTypeName ? `${pkg.boxTypeName} · ` : ''}
          {formatDimensions(pkg.lengthCm, pkg.widthCm, pkg.heightCm)} ·{' '}
          {pkg.volumeM3.toFixed(2)} m³
        </p>
      </div>
    </div>
  );
}

export function LocationDetailSheet({
  location,
  rackMeta,
  open,
  onOpenChange,
  onEdit,
  onToggleStatus,
  onShowQr,
  onOpenFullPage,
  onManageBoxTypes,
}: Props) {
  const addLocationPackage = useLocationStore((state) => state.addLocationPackage);
  const deleteLocationPackage = useLocationStore(
    (state) => state.deleteLocationPackage
  );
  const boxTypes = useBoxTypesStore((state) => state.items);
  const boxTypesLoaded = useBoxTypesStore((state) => state.loaded);
  const fetchBoxTypes = useBoxTypesStore((state) => state.fetchBoxTypes);
  const createBoxType = useBoxTypesStore((state) => state.createBoxType);

  const [search, setSearch] = useState('');
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());
  const [confirmingPkgId, setConfirmingPkgId] = useState<string | null>(null);
  const [deletingPkgId, setDeletingPkgId] = useState<string | null>(null);
  const [packageQr, setPackageQr] = useState<{
    code: string;
    subtitle: string;
  } | null>(null);

  const [packFormOpen, setPackFormOpen] = useState(false);
  const [packProductKey, setPackProductKey] = useState('');
  const [packBoxTypeId, setPackBoxTypeId] = useState('');
  const [packUnits, setPackUnits] = useState('1');
  const [packLengthCm, setPackLengthCm] = useState('100');
  const [packWidthCm, setPackWidthCm] = useState('60');
  const [packHeightCm, setPackHeightCm] = useState('100');
  const [packSaving, setPackSaving] = useState(false);
  const [creatingBoxType, setCreatingBoxType] = useState(false);
  const [newBoxName, setNewBoxName] = useState('');
  const [newBoxKind, setNewBoxKind] = useState<BoxTypeKind>('BOX');
  const [newBoxUnitsCapacity, setNewBoxUnitsCapacity] = useState('3');
  const [newBoxLengthCm, setNewBoxLengthCm] = useState('100');
  const [newBoxWidthCm, setNewBoxWidthCm] = useState('60');
  const [newBoxHeightCm, setNewBoxHeightCm] = useState('100');
  const [creatingBoxSaving, setCreatingBoxSaving] = useState(false);

  const locationId = location?.id ?? null;

  useEffect(() => {
    setSearch('');
    setCollapsedKeys(new Set());
    setConfirmingPkgId(null);
    setPackageQr(null);
    setPackFormOpen(false);
    setPackProductKey('');
    setPackBoxTypeId('');
    setPackUnits('1');
    setPackLengthCm('100');
    setPackWidthCm('60');
    setPackHeightCm('100');
    setCreatingBoxType(false);
    setNewBoxName('');
    setNewBoxKind('BOX');
    setNewBoxUnitsCapacity('3');
    setNewBoxLengthCm('100');
    setNewBoxWidthCm('60');
    setNewBoxHeightCm('100');
  }, [locationId]);

  useEffect(() => {
    if (open) {
      void fetchBoxTypes().catch(() => undefined);
    }
  }, [fetchBoxTypes, open]);

  const metrics = useMemo(() => {
    if (!location) return null;
    return getLocationOccupancy(location, rackMeta ?? null);
  }, [location, rackMeta]);

  const dimensions = useMemo(() => {
    if (!location) return null;
    return getLocationDimensions(location, rackMeta ?? null);
  }, [location, rackMeta]);

  const activeBoxTypes = useMemo(
    () =>
      boxTypes
        .filter((boxType) => boxType.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [boxTypes]
  );

  const packaging = useMemo(
    () => metrics?.packaging ?? [],
    [metrics]
  );

  const packableSummaries = useMemo(
    () => packaging.filter((summary) => summary.unpackedUnits > 0),
    [packaging]
  );

  const packTarget = useMemo(
    () =>
      packableSummaries.find((summary) => summary.key === packProductKey) ??
      null,
    [packableSummaries, packProductKey]
  );

  const packBoxTypes = useMemo(
    () =>
      packTarget
        ? boxTypesForProduct(activeBoxTypes, packTarget.product)
        : [],
    [activeBoxTypes, packTarget]
  );

  const filteredPackaging = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return packaging;
    return packaging.filter((summary) => {
      if (summary.product.name.toLowerCase().includes(query)) return true;
      if (summary.product.sku.toLowerCase().includes(query)) return true;
      return summary.packages.some(
        (pkg) =>
          pkg.code.toLowerCase().includes(query) ||
          (pkg.boxTypeName ?? '').toLowerCase().includes(query)
      );
    });
  }, [packaging, search]);

  useEffect(() => {
    if (!packFormOpen || creatingBoxType || !boxTypesLoaded || !packTarget) {
      return;
    }
    if (packBoxTypes.length === 0) {
      return;
    }
    if (!packBoxTypeId || !packBoxTypes.some((bt) => bt.id === packBoxTypeId)) {
      const preferred =
        packBoxTypes.find((boxType) => boxType.isDefault) ?? packBoxTypes[0];
      setPackBoxTypeId(preferred.id);
      setPackUnits(
        String(
          Math.max(
            1,
            Math.min(packTarget.unpackedUnits, preferred.unitsCapacity || 1)
          )
        )
      );
      setPackLengthCm(String(preferred.lengthCm));
      setPackWidthCm(String(preferred.widthCm));
      setPackHeightCm(String(preferred.heightCm));
    }
  }, [
    boxTypesLoaded,
    creatingBoxType,
    packBoxTypeId,
    packBoxTypes,
    packFormOpen,
    packTarget,
  ]);

  if (!location || !metrics || !dimensions) {
    return null;
  }

  const active = location.status === 'ACTIVE';
  const occupancyLimit = dimensions.occupancyLimit;
  const overLimit = metrics.occupancyPct > occupancyLimit;
  const breadcrumb = `${location.warehouseCity} — ${location.warehouseCode} / ${location.zone}${
    location.rack ? ` / Rack ${location.rack}` : ''
  }${location.level ? ` / Nivel ${location.level}` : ''}`;

  const targetSummary = packTarget;
  const selectedBoxType =
    packBoxTypes.find((boxType) => boxType.id === packBoxTypeId) ?? null;
  const packVolume = Number(
    (
      ((Number(packLengthCm) || 0) *
        (Number(packWidthCm) || 0) *
        (Number(packHeightCm) || 0)) /
      1_000_000
    ).toFixed(4)
  );

  const applyBoxTypeToForm = (boxType: BoxType, remaining: number) => {
    setPackBoxTypeId(boxType.id);
    setPackUnits(
      String(Math.max(1, Math.min(remaining, boxType.unitsCapacity || 1)))
    );
    setPackLengthCm(String(boxType.lengthCm));
    setPackWidthCm(String(boxType.widthCm));
    setPackHeightCm(String(boxType.heightCm));
  };

  const openPackageForm = (summary?: ProductPackagingSummary) => {
    const target = summary && summary.unpackedUnits > 0 ? summary : packableSummaries[0];
    if (!target) {
      toast.info('Todas las unidades de esta ubicación ya están empaquetadas.');
      return;
    }
    const configs = boxTypesForProduct(activeBoxTypes, target.product);
    const preferred = configs.find((boxType) => boxType.isDefault) ?? configs[0] ?? null;
    setPackProductKey(target.key);
    setCreatingBoxType(false);
    if (preferred) {
      applyBoxTypeToForm(preferred, target.unpackedUnits);
    } else {
      setPackBoxTypeId('');
      setPackUnits(String(Math.max(1, Math.min(target.unpackedUnits, 1))));
      setPackLengthCm('100');
      setPackWidthCm('60');
      setPackHeightCm('100');
    }
    setPackFormOpen(true);
    void fetchBoxTypes().catch(() => undefined);
  };

  const changePackProduct = (key: string) => {
    setPackProductKey(key);
    setCreatingBoxType(false);
    const summary = packableSummaries.find((item) => item.key === key);
    if (!summary) return;
    const configs = boxTypesForProduct(activeBoxTypes, summary.product);
    const preferred = configs.find((boxType) => boxType.isDefault) ?? configs[0] ?? null;
    if (preferred) {
      applyBoxTypeToForm(preferred, summary.unpackedUnits);
    } else {
      setPackBoxTypeId('');
      setPackUnits(String(Math.max(1, Math.min(summary.unpackedUnits, 1))));
      setPackLengthCm('100');
      setPackWidthCm('60');
      setPackHeightCm('100');
    }
  };

  const changePackBoxType = (id: string) => {
    const boxType = packBoxTypes.find((item) => item.id === id);
    if (!boxType || !targetSummary) return;
    applyBoxTypeToForm(boxType, targetSummary.unpackedUnits);
  };

  const startCreateBoxTypeForProduct = () => {
    if (!targetSummary) return;
    const remaining = targetSummary.unpackedUnits;
    setNewBoxName(`Caja ${targetSummary.product.name}`);
    setNewBoxKind('BOX');
    setNewBoxUnitsCapacity(String(Math.max(1, Math.min(remaining, 4))));
    setNewBoxLengthCm('100');
    setNewBoxWidthCm('60');
    setNewBoxHeightCm('100');
    setCreatingBoxType(true);
  };

  const handleCreateBoxTypeForProduct = async () => {
    if (!targetSummary || creatingBoxSaving) return;
    const product = targetSummary.product;
    if (!product.variantId && !product.sku) {
      toast.error('El producto no tiene una variante asociada.');
      return;
    }
    const name = newBoxName.trim();
    const lengthCm = Math.round(Number(newBoxLengthCm));
    const widthCm = Math.round(Number(newBoxWidthCm));
    const heightCm = Math.round(Number(newBoxHeightCm));
    const capacity = Math.round(Number(newBoxUnitsCapacity));
    if (!name) {
      toast.error('Ingresa un nombre para la caja.');
      return;
    }
    if (
      !Number.isFinite(lengthCm) ||
      !Number.isFinite(widthCm) ||
      !Number.isFinite(heightCm) ||
      lengthCm < 1 ||
      widthCm < 1 ||
      heightCm < 1
    ) {
      toast.error('Ingresa medidas válidas en centímetros.');
      return;
    }
    if (newBoxKind !== 'UNIT' && (!Number.isFinite(capacity) || capacity < 1)) {
      toast.error('Ingresa cuántas unidades suele llevar esta caja.');
      return;
    }
    setCreatingBoxSaving(true);
    try {
      const created = await createBoxType({
        variantId: product.variantId ?? undefined,
        variantSku: product.sku || undefined,
        name,
        kind: newBoxKind,
        lengthCm,
        widthCm,
        heightCm,
        unitsCapacity: newBoxKind === 'UNIT' ? 1 : capacity,
        isDefault: true,
      });
      applyBoxTypeToForm(created, targetSummary.unpackedUnits);
      setCreatingBoxType(false);
      toast.success('Caja creada para el producto.');
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo crear la caja del producto.')
      );
    } finally {
      setCreatingBoxSaving(false);
    }
  };

  const handleAddPackage = async () => {
    if (!targetSummary || !selectedBoxType || packSaving) return;
    const units = Math.trunc(Number(packUnits));
    if (!Number.isFinite(units) || units < 1) {
      toast.error('Ingresa una cantidad de unidades válida.');
      return;
    }
    if (units > targetSummary.unpackedUnits) {
      toast.error(
        `Solo hay ${targetSummary.unpackedUnits} ${
          targetSummary.unpackedUnits === 1
            ? 'unidad sin empaquetar'
            : 'unidades sin empaquetar'
        } de este producto.`
      );
      return;
    }
    const lengthCm = Math.round(Number(packLengthCm));
    const widthCm = Math.round(Number(packWidthCm));
    const heightCm = Math.round(Number(packHeightCm));
    if (
      !Number.isFinite(lengthCm) ||
      !Number.isFinite(widthCm) ||
      !Number.isFinite(heightCm) ||
      lengthCm < 1 ||
      widthCm < 1 ||
      heightCm < 1
    ) {
      toast.error('Ingresa medidas válidas en centímetros para esta caja.');
      return;
    }
    const product = targetSummary.product;
    if (!product.variantId && !product.sku) {
      toast.error('El producto no tiene una variante asociada.');
      return;
    }
    setPackSaving(true);
    try {
      await addLocationPackage(location.id, {
        variantId: product.variantId ?? undefined,
        variantSku: product.sku || undefined,
        productName: product.name,
        boxTypeId: selectedBoxType.id,
        units,
        lengthCm,
        widthCm,
        heightCm,
      });
      toast.success(
        `${KIND_LABEL[selectedBoxType.kind]} registrada en ${location.code}.`,
        {
          description: `${selectedBoxType.name} · ${units} ${
            units === 1 ? 'unidad' : 'unidades'
          } · ${lengthCm}×${widthCm}×${heightCm} cm`,
        }
      );
      setPackFormOpen(false);
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo registrar el empaque.')
      );
    } finally {
      setPackSaving(false);
    }
  };

  const handleDeletePackage = async (packageId: string) => {
    if (deletingPkgId) return;
    setDeletingPkgId(packageId);
    try {
      await deleteLocationPackage(location.id, packageId);
      toast.success('Empaque eliminado correctamente.');
      setConfirmingPkgId(null);
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo eliminar el empaque.')
      );
    } finally {
      setDeletingPkgId(null);
    }
  };

  const toggleSummary = (key: string) => {
    setCollapsedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const totalPackages = metrics.boxesCount + metrics.stacksCount + metrics.unitPackagesCount;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          showClose
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="space-y-0 border-b border-gray-100 px-5 py-4 pr-11 text-left dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="font-mono text-lg tracking-tight">
                    {location.code}
                  </SheetTitle>
                  <button
                    type="button"
                    onClick={() => onEdit(location)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                    aria-label="Editar ubicación"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none',
                      active
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        active ? 'bg-emerald-500' : 'bg-gray-400'
                      )}
                    />
                    {active ? 'Operativa' : 'Inactiva'}
                  </span>
                </div>
                <SheetDescription className="mt-1.5 text-xs leading-relaxed">
                  {breadcrumb}
                </SheetDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onShowQr(location)}
                className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
              >
                <QrCode className="h-3.5 w-3.5" />
                Ver QR
              </Button>
            </div>
            {location.name.trim() && (
              <p className="mt-2 text-xs font-medium text-gray-500 dark:text-slate-400">
                {location.name}
              </p>
            )}
            {!active && location.deactivation && (
              <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                Desactivada por {location.deactivation.deactivatedBy}:{' '}
                {location.deactivation.reason}
              </p>
            )}
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <section className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Capacidad de almacenamiento
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    Capacidad útil
                  </p>
                  <p className="mt-1 text-lg font-semibold text-gray-900 dark:text-slate-100">
                    {formatVolume(metrics.capacity)}{' '}
                    <span className="text-xs font-medium text-gray-400">m³</span>
                  </p>
                </div>
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    Volumen ocupado
                  </p>
                  <p className="mt-1 text-lg font-semibold text-gray-900 dark:text-slate-100">
                    {formatVolume(metrics.usedVolume)}{' '}
                    <span className="text-xs font-medium text-gray-400">m³</span>
                  </p>
                </div>
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    Volumen disponible
                  </p>
                  <p className="mt-1 text-lg font-semibold text-gray-900 dark:text-slate-100">
                    {formatVolume(metrics.freeVolume)}{' '}
                    <span className="text-xs font-medium text-gray-400">m³</span>
                  </p>
                </div>
                <div
                  className={cn(
                    'rounded-lg border px-3 py-2.5',
                    metrics.tone.borderClass,
                    metrics.tone.bgClass
                  )}
                >
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    Ocupación
                  </p>
                  <p
                    className={cn(
                      'mt-1 text-lg font-semibold',
                      metrics.tone.textClass
                    )}
                  >
                    {metrics.occupancyPct}%
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                  <span
                    className={cn(
                      'block h-full rounded-full transition-all',
                      metrics.tone.barClass
                    )}
                    style={{ width: `${Math.max(metrics.occupancyPct, 2)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 dark:text-slate-400">
                  <span>
                    Dimensiones útiles: {dimensions.width} m de ancho ×{' '}
                    {dimensions.depth} m de profundidad × {dimensions.height} m
                    de altura.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500 dark:text-slate-400">
                  <span>Peso máx.: {dimensions.maxWeight} kg</span>
                  <span>Límite operativo: {occupancyLimit}%</span>
                  {overLimit && (
                    <span className="font-medium text-orange-600 dark:text-orange-400">
                      Ocupación sobre el límite operativo
                    </span>
                  )}
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    Mercadería almacenada
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                    {totalPackages}{' '}
                    {totalPackages === 1 ? 'empaque' : 'empaques'} ·{' '}
                    {metrics.totalUnits}{' '}
                    {metrics.totalUnits === 1 ? 'unidad' : 'unidades'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {onManageBoxTypes && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={onManageBoxTypes}
                      className="h-8 gap-1.5 px-2 text-xs text-gray-600 dark:text-slate-300"
                    >
                      <Boxes className="h-3.5 w-3.5" />
                      Cajas por producto
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openPackageForm()}
                    disabled={packableSummaries.length === 0}
                    className="h-8 gap-1.5 bg-blue-600 px-2.5 text-xs text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Agregar caja
                  </Button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar por producto, SKU o identificador..."
                  className="h-9 pl-8 text-xs"
                />
              </div>

              {packFormOpen && (
                <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 dark:border-blue-500/30 dark:bg-blue-500/5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-gray-800 dark:text-slate-100">
                      <PackagePlus className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                      Empaquetar mercadería
                    </p>
                    <button
                      type="button"
                      onClick={() => setPackFormOpen(false)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-white dark:text-slate-400 dark:hover:bg-slate-800"
                      aria-label="Cerrar formulario de empaque"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {packableSummaries.length === 0 ? (
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Todas las unidades de esta ubicación ya están empaquetadas.
                    </p>
                  ) : !boxTypesLoaded ? (
                    <div className="flex items-center gap-2 py-2 text-xs text-gray-500 dark:text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Cargando cajas de los productos...
                    </div>
                  ) : !targetSummary ? (
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Selecciona un producto para empaquetar.
                    </p>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="pack-product"
                          className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-slate-300"
                        >
                          Producto
                        </label>
                        <select
                          id="pack-product"
                          value={packProductKey}
                          onChange={(event) =>
                            changePackProduct(event.target.value)
                          }
                          className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {packableSummaries.map((summary) => (
                            <option key={summary.key} value={summary.key}>
                              {summary.product.name}
                              {summary.product.sku
                                ? ` · ${summary.product.sku}`
                                : ''}{' '}
                              ({summary.unpackedUnits} sin empacar)
                            </option>
                          ))}
                        </select>
                      </div>

                      {creatingBoxType ? (
                        <div className="space-y-2.5 rounded-lg border border-blue-200 bg-white p-3 dark:border-blue-500/30 dark:bg-slate-900">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold text-gray-800 dark:text-slate-100">
                              Nueva caja para {targetSummary.product.name}
                            </p>
                            <button
                              type="button"
                              onClick={() => setCreatingBoxType(false)}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                              aria-label="Cancelar nueva caja"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div>
                            <label
                              htmlFor="new-box-name"
                              className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-slate-300"
                            >
                              Nombre de la caja
                            </label>
                            <Input
                              id="new-box-name"
                              value={newBoxName}
                              onChange={(event) =>
                                setNewBoxName(event.target.value)
                              }
                              placeholder="Ej. Caja silla x3"
                              className="h-8 text-xs"
                              maxLength={80}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label
                                htmlFor="new-box-kind"
                                className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-slate-300"
                              >
                                Tipo
                              </label>
                              <select
                                id="new-box-kind"
                                value={newBoxKind}
                                onChange={(event) => {
                                  const kind = event.target
                                    .value as BoxTypeKind;
                                  setNewBoxKind(kind);
                                  if (kind === 'UNIT') {
                                    setNewBoxUnitsCapacity('1');
                                  }
                                }}
                                className="h-8 w-full rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <option value="BOX">Caja</option>
                                <option value="STACK">Grupo apilado</option>
                                <option value="UNIT">Unidad sin embalaje</option>
                              </select>
                            </div>
                            <div>
                              <label
                                htmlFor="new-box-capacity"
                                className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-slate-300"
                              >
                                Unidades sugeridas
                              </label>
                              <Input
                                id="new-box-capacity"
                                type="number"
                                min={1}
                                max={1000}
                                disabled={newBoxKind === 'UNIT'}
                                value={
                                  newBoxKind === 'UNIT'
                                    ? '1'
                                    : newBoxUnitsCapacity
                                }
                                onChange={(event) =>
                                  setNewBoxUnitsCapacity(event.target.value)
                                }
                                className="h-8 text-xs disabled:bg-gray-50"
                              />
                            </div>
                          </div>
                          <div>
                            <p className="mb-1 text-[11px] font-medium text-gray-600 dark:text-slate-300">
                              Medidas de la caja (cm)
                            </p>
                            <div className="grid grid-cols-3 gap-2">
                              <Input
                                aria-label="Largo en centímetros"
                                type="number"
                                min={1}
                                max={500}
                                value={newBoxLengthCm}
                                onChange={(event) =>
                                  setNewBoxLengthCm(event.target.value)
                                }
                                placeholder="Largo"
                                className="h-8 text-xs"
                              />
                              <Input
                                aria-label="Ancho en centímetros"
                                type="number"
                                min={1}
                                max={500}
                                value={newBoxWidthCm}
                                onChange={(event) =>
                                  setNewBoxWidthCm(event.target.value)
                                }
                                placeholder="Ancho"
                                className="h-8 text-xs"
                              />
                              <Input
                                aria-label="Alto en centímetros"
                                type="number"
                                min={1}
                                max={500}
                                value={newBoxHeightCm}
                                onChange={(event) =>
                                  setNewBoxHeightCm(event.target.value)
                                }
                                placeholder="Alto"
                                className="h-8 text-xs"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setCreatingBoxType(false)}
                              className="h-8 text-xs"
                            >
                              Cancelar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => void handleCreateBoxTypeForProduct()}
                              disabled={creatingBoxSaving}
                              className="h-8 gap-1.5 bg-blue-600 px-3 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                            >
                              {creatingBoxSaving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              Guardar caja
                            </Button>
                          </div>
                        </div>
                      ) : packBoxTypes.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-gray-300 bg-white px-3 py-3 text-center dark:border-slate-600 dark:bg-slate-900">
                          <p className="text-[11px] text-gray-600 dark:text-slate-300">
                            Este producto aún no tiene cajas configuradas.
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={startCreateBoxTypeForProduct}
                            className="mt-2 h-8 gap-1.5 text-xs"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Crear caja para este producto
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <label
                                htmlFor="pack-box-type"
                                className="block text-[11px] font-medium text-gray-600 dark:text-slate-300"
                              >
                                Caja del producto
                              </label>
                              <button
                                type="button"
                                onClick={startCreateBoxTypeForProduct}
                                className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                + Nueva caja
                              </button>
                            </div>
                            <select
                              id="pack-box-type"
                              value={packBoxTypeId}
                              onChange={(event) =>
                                changePackBoxType(event.target.value)
                              }
                              className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {packBoxTypes.map((boxType) => (
                                <option key={boxType.id} value={boxType.id}>
                                  {boxType.name} · {KIND_LABEL[boxType.kind]} ·{' '}
                                  {boxType.lengthCm}×{boxType.widthCm}×
                                  {boxType.heightCm} cm · sugerido{' '}
                                  {boxType.unitsCapacity}{' '}
                                  {boxType.unitsCapacity === 1
                                    ? 'ud'
                                    : 'uds'}
                                </option>
                              ))}
                            </select>
                            {selectedBoxType && (
                              <p className="mt-1 text-[11px] text-gray-500 dark:text-slate-400">
                                {selectedBoxType.description.trim() ||
                                  'Puedes ajustar las unidades y medidas para esta caja en particular.'}
                                {selectedBoxType.maxWeightKg !== null
                                  ? ` · Peso máx. ${selectedBoxType.maxWeightKg} kg`
                                  : ''}
                              </p>
                            )}
                          </div>

                          {selectedBoxType && (
                            <>
                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label
                                    htmlFor="pack-units"
                                    className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-slate-300"
                                  >
                                    Unidades en esta caja
                                  </label>
                                  <Input
                                    id="pack-units"
                                    type="number"
                                    min={1}
                                    max={targetSummary.unpackedUnits}
                                    value={packUnits}
                                    onChange={(event) =>
                                      setPackUnits(event.target.value)
                                    }
                                    className="h-9 text-xs"
                                  />
                                  <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                                    Sugerido: {selectedBoxType.unitsCapacity} ·
                                    Sin empaquetar:{' '}
                                    {targetSummary.unpackedUnits}
                                  </p>
                                </div>
                                <div>
                                  <p className="mb-1 text-[11px] font-medium text-gray-600 dark:text-slate-300">
                                    Volumen de esta caja
                                  </p>
                                  <div className="flex h-9 items-center rounded-md border border-gray-200 bg-gray-50 px-2.5 text-xs font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                                    {packVolume} m³
                                  </div>
                                </div>
                              </div>

                              <div>
                                <p className="mb-1 text-[11px] font-medium text-gray-600 dark:text-slate-300">
                                  Medidas de esta caja (cm)
                                </p>
                                <div className="grid grid-cols-3 gap-2">
                                  <Input
                                    aria-label="Largo en centímetros"
                                    type="number"
                                    min={1}
                                    max={500}
                                    value={packLengthCm}
                                    onChange={(event) =>
                                      setPackLengthCm(event.target.value)
                                    }
                                    placeholder="Largo"
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    aria-label="Ancho en centímetros"
                                    type="number"
                                    min={1}
                                    max={500}
                                    value={packWidthCm}
                                    onChange={(event) =>
                                      setPackWidthCm(event.target.value)
                                    }
                                    placeholder="Ancho"
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    aria-label="Alto en centímetros"
                                    type="number"
                                    min={1}
                                    max={500}
                                    value={packHeightCm}
                                    onChange={(event) =>
                                      setPackHeightCm(event.target.value)
                                    }
                                    placeholder="Alto"
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                                  Se guardan con esta caja; no cambian la
                                  configuración del producto.
                                </p>
                              </div>

                              <div className="flex items-center justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setPackFormOpen(false)}
                                  className="h-9 text-xs"
                                >
                                  Cancelar
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => void handleAddPackage()}
                                  disabled={
                                    packSaving ||
                                    Number(packUnits) < 1 ||
                                    Number(packLengthCm) < 1 ||
                                    Number(packWidthCm) < 1 ||
                                    Number(packHeightCm) < 1
                                  }
                                  className="h-9 gap-1.5 bg-blue-600 px-3 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                                >
                                  {packSaving ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Plus className="h-3.5 w-3.5" />
                                  )}
                                  Empaquetar
                                </Button>
                              </div>
                              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                                Quedarán{' '}
                                {Math.max(
                                  0,
                                  targetSummary.unpackedUnits -
                                    (Number(packUnits) || 0)
                                )}{' '}
                                {targetSummary.unpackedUnits -
                                  (Number(packUnits) || 0) ===
                                1
                                  ? 'unidad sin empaquetar'
                                  : 'unidades sin empaquetar'}{' '}
                                de este producto. El código se genera
                                automáticamente.
                              </p>
                            </>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              {filteredPackaging.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-5 py-8 text-center dark:border-slate-700">
                  <Package className="h-7 w-7 text-gray-400" />
                  <p className="mt-2.5 text-xs font-medium text-gray-700 dark:text-slate-200">
                    {packaging.length === 0
                      ? 'Sin mercadería almacenada'
                      : 'No hay resultados para la búsqueda'}
                  </p>
                  <p className="mt-1 max-w-xs text-[11px] text-gray-500 dark:text-slate-400">
                    {packaging.length === 0
                      ? 'Cuando esta ubicación reciba existencias podrás empaquetarlas como cajas, grupos apilados o unidades.'
                      : 'Prueba con el nombre del producto, SKU o código de empaque.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredPackaging.map((summary) => {
                    const collapsed = collapsedKeys.has(summary.key);
                    const parts: string[] = [];
                    if (summary.boxes.length > 0) {
                      parts.push(
                        `${summary.boxes.length} ${
                          summary.boxes.length === 1 ? 'caja' : 'cajas'
                        }`
                      );
                    }
                    if (summary.stacks.length > 0) {
                      parts.push(
                        `${summary.stacks.length} ${
                          summary.stacks.length === 1
                            ? 'grupo apilado'
                            : 'grupos apilados'
                        }`
                      );
                    }
                    if (summary.totalUnits > 0) {
                      parts.push(`${summary.totalUnits} uds`);
                    }
                    parts.push(`${summary.totalVolume.toFixed(2)} m³`);
                    return (
                      <article
                        key={summary.key}
                        className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSummary(summary.key)}
                          className="flex w-full items-start justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-gray-50/70 dark:hover:bg-slate-800/40"
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold uppercase tracking-tight text-gray-800 dark:text-slate-100">
                              {summary.product.name}
                            </p>
                            <p className="mt-1 text-[11px] text-gray-500 dark:text-slate-400">
                              {parts.join(' · ')}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {summary.product.sku && (
                                <span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {summary.product.sku}
                                </span>
                              )}
                              {summary.unpackedUnits > 0 && (
                                <span className="rounded border border-dashed border-gray-300 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 dark:border-slate-600 dark:text-slate-400">
                                  {summary.unpackedUnits}{' '}
                                  {summary.unpackedUnits === 1
                                    ? 'unidad sin embalaje'
                                    : 'unidades sin embalaje'}
                                </span>
                              )}
                            </div>
                          </div>
                          <ChevronDown
                            className={cn(
                              'mt-0.5 h-4 w-4 shrink-0 text-gray-400 transition-transform',
                              collapsed && '-rotate-90'
                            )}
                          />
                        </button>

                        {!collapsed && (
                          <div className="space-y-3 border-t border-gray-100 px-3.5 pb-3.5 pt-3 dark:border-slate-800">
                            {summary.boxes.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                                  Cajas ({summary.boxes.length})
                                </p>
                                {summary.boxes.map((pkg) => (
                                  <PackageRow
                                    key={pkg.id}
                                    pkg={pkg}
                                    confirming={confirmingPkgId === pkg.id}
                                    deleting={deletingPkgId === pkg.id}
                                    onAskDelete={() =>
                                      setConfirmingPkgId(pkg.id)
                                    }
                                    onConfirmDelete={() =>
                                      void handleDeletePackage(pkg.id)
                                    }
                                    onCancelDelete={() =>
                                      setConfirmingPkgId(null)
                                    }
                                    onShowQr={() =>
                                      setPackageQr({
                                        code: pkg.code,
                                        subtitle: `${summary.product.name} · ${pkg.units} ${
                                          pkg.units === 1 ? 'unidad' : 'unidades'
                                        }`,
                                      })
                                    }
                                  />
                                ))}
                              </div>
                            )}

                            {summary.stacks.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                                  Grupos apilados ({summary.stacks.length})
                                </p>
                                {summary.stacks.map((pkg) => (
                                  <PackageRow
                                    key={pkg.id}
                                    pkg={pkg}
                                    confirming={confirmingPkgId === pkg.id}
                                    deleting={deletingPkgId === pkg.id}
                                    onAskDelete={() =>
                                      setConfirmingPkgId(pkg.id)
                                    }
                                    onConfirmDelete={() =>
                                      void handleDeletePackage(pkg.id)
                                    }
                                    onCancelDelete={() =>
                                      setConfirmingPkgId(null)
                                    }
                                    onShowQr={() =>
                                      setPackageQr({
                                        code: pkg.code,
                                        subtitle: `${summary.product.name} · ${pkg.units} ${
                                          pkg.units === 1 ? 'unidad' : 'unidades'
                                        }`,
                                      })
                                    }
                                  />
                                ))}
                              </div>
                            )}

                            {summary.unitsWithoutPackaging.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                                  Unidades sin embalaje (
                                  {summary.unitsWithoutPackaging.length})
                                </p>
                                {summary.unitsWithoutPackaging.map((pkg) => (
                                  <PackageRow
                                    key={pkg.id}
                                    pkg={pkg}
                                    confirming={confirmingPkgId === pkg.id}
                                    deleting={deletingPkgId === pkg.id}
                                    onAskDelete={() =>
                                      setConfirmingPkgId(pkg.id)
                                    }
                                    onConfirmDelete={() =>
                                      void handleDeletePackage(pkg.id)
                                    }
                                    onCancelDelete={() =>
                                      setConfirmingPkgId(null)
                                    }
                                    onShowQr={() =>
                                      setPackageQr({
                                        code: pkg.code,
                                        subtitle: `${summary.product.name} · ${pkg.units} ${
                                          pkg.units === 1 ? 'unidad' : 'unidades'
                                        }`,
                                      })
                                    }
                                  />
                                ))}
                              </div>
                            )}

                            {summary.unpackedUnits > 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50/70 px-3 py-2 text-[11px] text-gray-600 dark:border-slate-600 dark:bg-slate-800/40 dark:text-slate-300">
                                <span>
                                  {summary.unpackedUnits}{' '}
                                  {summary.unpackedUnits === 1
                                    ? 'unidad sin empaquetar'
                                    : 'unidades sin empaquetar'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openPackageForm(summary)}
                                  className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                                >
                                  Empacar
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {location.observations.trim() && (
              <section className="rounded-lg border border-gray-200 bg-gray-50/70 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-800/40">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Observaciones
                </p>
                <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                  {location.observations}
                </p>
              </section>
            )}
          </div>

          <SheetFooter className="flex flex-row items-center justify-between gap-2 px-5 py-3.5 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenFullPage(location)}
              className="h-9 gap-1.5 text-xs"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Ver ficha completa
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onToggleStatus(location)}
              className={cn(
                'h-9 text-xs',
                active
                  ? 'text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10'
                  : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/10'
              )}
            >
              {active ? 'Desactivar' : 'Reactivar'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {packageQr && (
        <WarehouseQrLabelDialog
          open={Boolean(packageQr)}
          onOpenChange={(next) => {
            if (!next) setPackageQr(null);
          }}
          labelCode={`${location.warehouseCode}-${location.code}-${packageQr.code}`}
          subtitle={packageQr.subtitle}
        />
      )}
    </>
  );
}
