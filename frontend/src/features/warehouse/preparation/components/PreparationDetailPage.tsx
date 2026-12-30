// frontend/src/features/warehouse/preparation/components/PreparationDetailPage.tsx

'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  History,
  ListChecks,
  Loader2,
  Lock,
  MapPin,
  MoreVertical,
  Package,
  Play,
  Printer,
  ScanBarcode,
  Search,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTeamUsers } from '@/features/team/hooks/useTeam';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import { useInventoryWarehouses } from '@/features/warehouse/inventory/hooks/useInventoryData';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import { locationMatchesWarehouse } from '@/features/warehouse/locations/utils/location-warehouse-match';
import { cn, getApiErrorMessage } from '@/lib/utils';
import type {
  PreparationOrder,
  PreparationOrderItem,
  PreparationStatus,
} from '../types/preparation.types';
import { readPreparationOrders } from '../utils/preparation-local';
import {
  nextIncidentCode,
  readPickingActivityMap,
  writePickingActivityMap,
  type PickingActivityEvent,
  type PickingActivityMap,
  type PickingLocationBreakdownRow,
} from '../utils/preparation-activity';
import { PreparationAssignDialog } from './PreparationAssignDialog';
import { PreparationHistoryDialog } from './PreparationHistoryDialog';
import {
  PreparationIncidentSheet,
  type SubmitIncidentPayload,
} from './PreparationIncidentSheet';
import { PreparationScanDialog } from './PreparationScanDialog';

interface PreparationDetailPageProps {
  orderId: string;
}

type ItemFilterStatus = 'all' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'INCIDENT';

interface StockLocationMatch {
  locationId: string;
  code: string;
  name: string;
  warehouseCode: string;
  warehouseCity: string;
  meta: string;
  physical: number;
  reserved: number;
  available: number;
  inOrderWarehouse: boolean;
}

type LocationBreakdownRow = PickingLocationBreakdownRow;

type LocationProgressMap = Record<string, Record<string, number>>;

const UNLOCATED_ID = '__UNLOCATED__';
const LOC_PROGRESS_PREFIX = 'unyx:picking-loc-progress:';

const numberFormatter = new Intl.NumberFormat('es-EC');

const ORDER_STATUS_META: Record<
  PreparationStatus,
  {
    label: string;
    className: string;
    icon: typeof Clock;
  }
> = {
  PENDING: {
    label: 'Pendiente',
    className: 'text-amber-700 dark:text-amber-300',
    icon: Clock,
  },
  ASSIGNED: {
    label: 'Asignado',
    className: 'text-indigo-600 dark:text-indigo-400',
    icon: UserRound,
  },
  IN_PROGRESS: {
    label: 'En preparación',
    className: 'text-blue-600 dark:text-blue-400',
    icon: Package,
  },
  IN_TRANSFER: {
    label: 'En transferencia',
    className: 'text-violet-600 dark:text-violet-400',
    icon: ArrowLeftRight,
  },
  READY: {
    label: 'Lista para despacho',
    className: 'text-emerald-600 dark:text-emerald-400',
    icon: CheckCircle2,
  },
};

const ITEM_STATUS_META: Record<
  Exclude<ItemFilterStatus, 'all'>,
  {
    label: string;
    className: string;
    icon: typeof Clock;
  }
> = {
  PENDING: {
    label: 'Pendiente',
    className: 'text-gray-500 dark:text-slate-400',
    icon: Clock,
  },
  IN_PROGRESS: {
    label: 'En preparación',
    className: 'text-blue-600 dark:text-blue-400',
    icon: Package,
  },
  COMPLETED: {
    label: 'Completado',
    className: 'text-emerald-600 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  INCIDENT: {
    label: 'Con incidencia',
    className: 'text-amber-600 dark:text-amber-400',
    icon: AlertTriangle,
  },
};

function readLocationProgress(orderId: string): LocationProgressMap {
  if (typeof window === 'undefined' || !orderId) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(`${LOC_PROGRESS_PREFIX}${orderId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as LocationProgressMap)
      : {};
  } catch {
    return {};
  }
}

function writeLocationProgress(orderId: string, map: LocationProgressMap): void {
  if (typeof window === 'undefined' || !orderId) {
    return;
  }
  try {
    window.localStorage.setItem(`${LOC_PROGRESS_PREFIX}${orderId}`, JSON.stringify(map));
  } catch {
    // best-effort persistence
  }
}

function getItemKey(item: PreparationOrderItem): string {
  return item.id ?? item.itemId;
}

function getItemStatus(item: PreparationOrderItem): Exclude<ItemFilterStatus, 'all'> {
  const required = Math.max(0, item.authorizedQuantity);
  const prepared = Math.max(0, item.preparedQuantity ?? 0);
  const missing = Math.max(0, item.missingQuantity ?? 0);

  if (required > 0 && prepared >= required) {
    return 'COMPLETED';
  }
  if (missing > 0) {
    return 'INCIDENT';
  }
  if (prepared > 0) {
    return 'IN_PROGRESS';
  }
  return 'PENDING';
}

function formatDate(value: string): string {
  if (!value) {
    return 'Por coordinar';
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function PreparationDetailPage({ orderId }: PreparationDetailPageProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const { warehouses, defaultWarehouse } = useInventoryWarehouses();
  const warehousesRef = useRef(warehouses);
  const defaultWarehouseRef = useRef(defaultWarehouse);
  warehousesRef.current = warehouses;
  defaultWarehouseRef.current = defaultWarehouse;
  const usersQuery = useTeamUsers();
  const locations = useLocationStore((state) => state.locations);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);

  const [order, setOrder] = useState<PreparationOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ItemFilterStatus>('all');
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [locationProgress, setLocationProgress] = useState<LocationProgressMap>({});
  const [locationInputs, setLocationInputs] = useState<Record<string, string>>({});
  const [activityMap, setActivityMap] = useState<PickingActivityMap>({});

  // Dialog / Sheet states
  const [assignOpen, setAssignOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [locationsTarget, setLocationsTarget] = useState<PreparationOrderItem | null>(null);
  const [incidentTarget, setIncidentTarget] = useState<PreparationOrderItem | null>(null);
  const [historyTarget, setHistoryTarget] = useState<PreparationOrderItem | null>(null);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setNotFound(false);

    const raw = orderId.trim();
    const rawNoHash = raw.replace(/^#/, '');
    const matchesTarget = (candidate: PreparationOrder) =>
      candidate.id === raw ||
      candidate.code === raw ||
      candidate.code.replace(/^#/, '') === rawNoHash ||
      candidate.orderNumber === raw;

    try {
      try {
        const serverOrder = await warehouseOpsApi.getPickingOrder(orderId);
        setOrder(serverOrder);
        setLocationProgress(readLocationProgress(serverOrder.id));
        setActivityMap(readPickingActivityMap(serverOrder.id));
        return;
      } catch {
        // Fallback: puede ocurrir si el contenedor backend aún no tiene GET /picking/:id
        // o si la orden solo existe en sessionStorage.
      }

      try {
        const serverOrders = await warehouseOpsApi.listPickingOrders();
        const serverMatch = serverOrders.find(matchesTarget);
        if (serverMatch) {
          setOrder(serverMatch);
          setLocationProgress(readLocationProgress(serverMatch.id));
          setActivityMap(readPickingActivityMap(serverMatch.id));
          return;
        }
      } catch {
        // Continúa al fallback de sessionStorage.
      }

      try {
        const sessionOrders = readPreparationOrders(
          warehousesRef.current,
          defaultWarehouseRef.current
        );
        const match = sessionOrders.find(matchesTarget);
        if (match) {
          const synced = await warehouseOpsApi
            .syncPickingOrders([match])
            .catch(() => [match]);
          const found = synced.find(matchesTarget) ?? match;
          setOrder(found);
          setLocationProgress(readLocationProgress(found.id));
          setActivityMap(readPickingActivityMap(found.id));
        } else {
          setOrder(null);
          setNotFound(true);
        }
      } catch {
        setOrder(null);
        setNotFound(true);
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    void fetchLocations(true).catch(() => undefined);
  }, [fetchLocations]);

  const orderWarehouse = useMemo(() => {
    if (!order) return null;
    if (order.warehouseId) {
      return (
        warehouses.find((warehouse) => warehouse.id === order.warehouseId) ?? {
          id: order.warehouseId,
          code: order.warehouseCode ?? '',
          name: order.warehouseName ?? order.warehouseCode ?? '',
          city: order.warehouseCity ?? null,
        }
      );
    }
    if (order.warehouseCode) {
      return (
        warehouses.find(
          (warehouse) =>
            warehouse.code.toUpperCase() === order.warehouseCode?.toUpperCase()
        ) ?? null
      );
    }
    // Respaldo: inferir bodega desde las secciones físicas donde viven los productos de la orden
    for (const item of order.items) {
      const skuUpper = item.variantSku.trim().toUpperCase();
      if (!skuUpper) continue;
      const locMatch = locations.find((loc) =>
        loc.products.some(
          (line) => line.sku.trim().toUpperCase() === skuUpper && line.physical > 0
        )
      );
      if (locMatch) {
        const matchedWh = warehouses.find((wh) => locationMatchesWarehouse(locMatch, wh));
        if (matchedWh) {
          return matchedWh;
        }
        if (locMatch.warehouseCode) {
          return {
            id: locMatch.warehouseId ?? '',
            code: locMatch.warehouseCode,
            name: locMatch.warehouseCity || locMatch.warehouseCode,
            city: locMatch.warehouseCity || null,
          };
        }
      }
    }
    return defaultWarehouse;
  }, [defaultWarehouse, locations, order, warehouses]);

  const getLocationsForSku = useCallback(
    (sku: string): StockLocationMatch[] => {
      const skuUpper = sku.trim().toUpperCase();
      if (!skuUpper) return [];
      const matches: StockLocationMatch[] = [];

      for (const loc of locations) {
        const line = loc.products.find(
          (candidate) => candidate.sku.trim().toUpperCase() === skuUpper
        );
        if (!line || line.physical <= 0) continue;
        const inOrderWarehouse = orderWarehouse
          ? locationMatchesWarehouse(loc, orderWarehouse)
          : true;
        const metaParts = [
          loc.zone,
          loc.rack ? `Rack ${loc.rack}` : '',
          loc.level ? `Nivel ${loc.level}` : '',
        ].filter(Boolean);
        matches.push({
          locationId: loc.id,
          code: loc.code,
          name: loc.name,
          warehouseCode: loc.warehouseCode,
          warehouseCity: loc.warehouseCity,
          meta: metaParts.join(' · '),
          physical: line.physical,
          reserved: line.reserved,
          available:
            typeof line.available === 'number'
              ? line.available
              : Math.max(0, line.physical - line.reserved - line.unavailable),
          inOrderWarehouse,
        });
      }

      return matches.sort((a, b) => {
        if (a.inOrderWarehouse !== b.inOrderWarehouse) {
          return a.inOrderWarehouse ? -1 : 1;
        }
        if (b.available !== a.available) {
          return b.available - a.available;
        }
        return a.code.localeCompare(b.code);
      });
    },
    [locations, orderWarehouse]
  );

  const getLocationBreakdown = useCallback(
    (item: PreparationOrderItem): LocationBreakdownRow[] => {
      const required = Math.max(0, Math.trunc(item.authorizedQuantity));
      const targetPrepared = Math.max(
        0,
        Math.min(required, Math.trunc(item.preparedQuantity ?? 0))
      );
      const itemKey = getItemKey(item);
      const savedMap = locationProgress[itemKey] ?? {};

      const allMatches = getLocationsForSku(item.variantSku);
      const inWarehouseMatches = allMatches.filter((match) => match.inOrderWarehouse);
      const candidates = inWarehouseMatches.length > 0 ? inWarehouseMatches : allMatches;

      // Priorizar la ubicación asignada en BD (si existe), luego mayor stock disponible/físico
      const ordered = [...candidates].sort((a, b) => {
        const aIsPreferred = item.locationId && a.locationId === item.locationId ? 0 : 1;
        const bIsPreferred = item.locationId && b.locationId === item.locationId ? 0 : 1;
        if (aIsPreferred !== bIsPreferred) {
          return aIsPreferred - bIsPreferred;
        }
        const aStock = Math.max(a.available, a.physical);
        const bStock = Math.max(b.available, b.physical);
        if (bStock !== aStock) {
          return bStock - aStock;
        }
        return a.code.localeCompare(b.code);
      });

      const rows: LocationBreakdownRow[] = [];

      if (ordered.length > 0) {
        let remaining = required;
        for (const match of ordered) {
          if (remaining <= 0) break;
          const capacity = Math.max(0, Math.trunc(Math.max(match.available, match.physical)));
          if (capacity <= 0) continue;
          const assigned = Math.min(remaining, capacity);
          rows.push({
            locationId: match.locationId,
            code: match.code,
            assigned,
            prepared: 0,
            pending: assigned,
            isRealLocation: true,
          });
          remaining -= assigned;
        }

        if (remaining > 0) {
          rows.push({
            locationId: UNLOCATED_ID,
            code: 'Sin ubicación',
            assigned: remaining,
            prepared: 0,
            pending: remaining,
            isRealLocation: false,
          });
        }
      } else if (item.locationId && item.locationCode) {
        rows.push({
          locationId: item.locationId,
          code: item.locationCode,
          assigned: required,
          prepared: 0,
          pending: required,
          isRealLocation: true,
        });
      } else {
        rows.push({
          locationId: UNLOCATED_ID,
          code: 'Sin ubicación',
          assigned: required,
          prepared: 0,
          pending: required,
          isRealLocation: false,
        });
      }

      // Reconciliar prepared por ubicación contra item.preparedQuantity
      let sumPrepared = 0;
      for (const row of rows) {
        const saved = Math.max(0, Math.trunc(savedMap[row.locationId] ?? 0));
        row.prepared = Math.min(row.assigned, saved);
        sumPrepared += row.prepared;
      }

      if (sumPrepared < targetPrepared) {
        let delta = targetPrepared - sumPrepared;
        for (const row of rows) {
          if (delta <= 0) break;
          const space = row.assigned - row.prepared;
          if (space <= 0) continue;
          const add = Math.min(space, delta);
          row.prepared += add;
          delta -= add;
        }
      } else if (sumPrepared > targetPrepared) {
        let excess = sumPrepared - targetPrepared;
        for (let i = rows.length - 1; i >= 0 && excess > 0; i -= 1) {
          const row = rows[i];
          if (!row || row.prepared <= 0) continue;
          const take = Math.min(row.prepared, excess);
          row.prepared -= take;
          excess -= take;
        }
      }

      for (const row of rows) {
        row.pending = Math.max(0, row.assigned - row.prepared);
      }

      return rows;
    },
    [getLocationsForSku, locationProgress]
  );

  const getDisplayLocationSummary = useCallback(
    (item: PreparationOrderItem): { label: string; isMulti: boolean; isEmpty: boolean } => {
      const breakdown = getLocationBreakdown(item);
      const realLocations = breakdown.filter((row) => row.isRealLocation);
      if (realLocations.length > 1) {
        return {
          label: `${realLocations.length} Secciones`,
          isMulti: true,
          isEmpty: false,
        };
      }
      if (realLocations.length === 1 && realLocations[0]) {
        return {
          label: realLocations[0].code,
          isMulti: false,
          isEmpty: false,
        };
      }
      return {
        label: 'Sin ubicación',
        isMulti: false,
        isEmpty: true,
      };
    },
    [getLocationBreakdown]
  );

  const items = useMemo(() => order?.items ?? [], [order?.items]);

  const metrics = useMemo(() => {
    const productsCount = items.length;
    const totalRequired = items.reduce(
      (sum, item) => sum + Math.max(0, item.authorizedQuantity),
      0
    );
    const totalPrepared = items.reduce(
      (sum, item) => sum + Math.max(0, item.preparedQuantity ?? 0),
      0
    );
    const totalPending = Math.max(0, totalRequired - totalPrepared);
    const progressPercent =
      totalRequired > 0
        ? Math.min(100, Math.round((totalPrepared / totalRequired) * 100))
        : 0;
    return {
      productsCount,
      totalRequired,
      totalPrepared,
      totalPending,
      progressPercent,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      const status = getItemStatus(item);
      if (statusFilter !== 'all' && status !== statusFilter) {
        return false;
      }
      if (query) {
        const locCodes = getLocationBreakdown(item).map((row) => row.code);
        const haystack = [item.productName, item.variantSku, ...locCodes]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [getLocationBreakdown, items, search, statusFilter]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  };

  const ensureExpanded = (key: string) => {
    setExpandedKeys((current) => (current.includes(key) ? current : [...current, key]));
  };

  const openIncidentDialog = (item: PreparationOrderItem) => {
    setIncidentTarget(item);
  };

  const appendActivity = (
    currentOrderId: string,
    itemKey: string,
    event: PickingActivityEvent
  ) => {
    setActivityMap((prev) => {
      const next: PickingActivityMap = {
        ...prev,
        [itemKey]: [event, ...(prev[itemKey] ?? [])],
      };
      writePickingActivityMap(currentOrderId, next);
      return next;
    });
  };

  const submitItemUpdate = async (
    item: PreparationOrderItem,
    payload: {
      preparedQuantity?: number;
      missingQuantity?: number;
      locationId?: string | null;
      note?: string;
    },
    successMessage: string
  ): Promise<boolean> => {
    if (!order) return false;
    if (order.status === 'PENDING') {
      toast.warning('Primero debes iniciar la preparación de la orden.');
      return false;
    }
    if (order.status === 'READY') {
      toast.warning('La preparación de esta orden ya fue finalizada.');
      return false;
    }
    setSaving(true);
    try {
      const updated = await warehouseOpsApi.updatePickingItem(
        order.id,
        getItemKey(item),
        payload
      );
      setOrder(updated);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      toast.success(successMessage);
      return true;
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        toast.error(
          'El backend no tiene la ruta actualizada de picking. Reconstruye y reinicia el contenedor (docker compose up -d --build backend).'
        );
      } else {
        toast.error(
          getApiErrorMessage(error, 'No se pudo actualizar el producto de la orden.')
        );
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const persistLocationBreakdown = (
    currentOrderId: string,
    itemKey: string,
    rows: LocationBreakdownRow[],
    updatedLocationId: string,
    nextRowPrepared: number
  ) => {
    const nextItemMap: Record<string, number> = {};
    for (const row of rows) {
      nextItemMap[row.locationId] =
        row.locationId === updatedLocationId ? nextRowPrepared : row.prepared;
    }
    setLocationProgress((prev) => {
      const next: LocationProgressMap = {
        ...prev,
        [itemKey]: nextItemMap,
      };
      writeLocationProgress(currentOrderId, next);
      return next;
    });
  };

  const handleConfirmLocationUnits = async (
    item: PreparationOrderItem,
    row: LocationBreakdownRow,
    delta: number
  ) => {
    if (!order) return;
    if (!Number.isFinite(delta) || delta < 1 || delta > row.pending) {
      toast.error(`Ingresa una cantidad válida entre 1 y ${row.pending}.`);
      return;
    }

    const itemKey = getItemKey(item);
    const required = Math.max(0, Math.trunc(item.authorizedQuantity));
    const currentTotalPrepared = Math.max(0, Math.trunc(item.preparedQuantity ?? 0));
    const nextTotalPrepared = Math.min(required, currentTotalPrepared + delta);
    const rows = getLocationBreakdown(item);
    const nextRowPrepared = Math.min(row.assigned, row.prepared + delta);

    const ok = await submitItemUpdate(
      item,
      {
        preparedQuantity: nextTotalPrepared,
        ...(row.isRealLocation ? { locationId: row.locationId } : {}),
      },
      `${row.code}: +${delta} ${delta === 1 ? 'unidad confirmada' : 'unidades confirmadas'} (${nextTotalPrepared}/${required}).`
    );

    if (ok) {
      persistLocationBreakdown(order.id, itemKey, rows, row.locationId, nextRowPrepared);
      appendActivity(order.id, itemKey, {
        id: `prep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'PREPARED',
        timestamp: new Date().toISOString(),
        responsible: order.responsibleName ?? 'Sin asignar',
        registeredUnits: delta,
        locationCode: row.code,
        accumulatedPrepared: nextTotalPrepared,
        totalRequired: required,
      });
      setLocationInputs((prev) => ({
        ...prev,
        [`${itemKey}:${row.locationId}`]: '0',
      }));
    }
  };

  const handleSubmitIncident = async (
    payload: SubmitIncidentPayload
  ): Promise<boolean> => {
    if (!incidentTarget || !order) return false;
    const itemKey = getItemKey(incidentTarget);
    const required = Math.max(0, Math.trunc(incidentTarget.authorizedQuantity));
    const currentMissing = Math.max(0, Math.trunc(incidentTarget.missingQuantity ?? 0));
    const nextMissing = Math.min(required, currentMissing + payload.affectedUnits);
    const incidentCode = nextIncidentCode(activityMap);

    const formattedNote = `${incidentCode} · ${payload.incidentType} · ${payload.affectedUnits} ${
      payload.affectedUnits === 1 ? 'ud.' : 'uds.'
    } · Ubicación: ${payload.locationCode} — ${payload.description}`;

    const ok = await submitItemUpdate(
      incidentTarget,
      {
        missingQuantity: nextMissing,
        note: formattedNote,
      },
      `Incidencia ${incidentCode} registrada en la orden.`
    );

    if (ok) {
      appendActivity(order.id, itemKey, {
        id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'INCIDENT',
        timestamp: new Date().toISOString(),
        responsible: order.responsibleName ?? 'Sin asignar',
        incidentCode,
        incidentType: payload.incidentType,
        affectedUnits: payload.affectedUnits,
        locationCode: payload.locationCode,
        description: payload.description,
        incidentStatus: 'Pendiente de resolución',
        evidenceNames: payload.evidenceNames,
      });
    }
    return ok;
  };

  const handleAssign = async (user: { id: string; name: string } | null) => {
    if (!order) return;
    setSaving(true);
    try {
      const updated = await warehouseOpsApi.assignPicking(order.id, {
        responsibleId: user?.id ?? null,
        responsibleName: user?.name ?? null,
      });
      setOrder(updated);
      toast.success(
        user ? `Responsable asignado: ${user.name}.` : 'Responsable removido.'
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo asignar el responsable.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStartPreparation = async () => {
    if (!order) return;
    setSaving(true);
    try {
      const responsibleName = currentUser
        ? `${currentUser.firstName} ${currentUser.lastName}`.trim() ||
          currentUser.email
        : null;
      const updated = await warehouseOpsApi.assignPicking(order.id, {
        status: 'ASSIGNED',
        ...(currentUser?.id ? { responsibleId: currentUser.id } : {}),
        ...(responsibleName ? { responsibleName } : {}),
      });
      setOrder(updated);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      toast.success('Orden asignada para preparación.', {
        description: responsibleName
          ? `Responsable asignado: ${responsibleName}.`
          : 'La orden quedó activa para registrar unidades.',
      });
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo iniciar la preparación.'));
    } finally {
      setSaving(false);
    }
  };

  const handleFinishPreparation = async () => {
    if (!order) return;
    setSaving(true);
    try {
      const updated = await warehouseOpsApi.assignPicking(order.id, {
        status: 'READY',
        preparedUnits: metrics.totalPrepared,
      });
      setOrder(updated);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      toast.success('Preparación finalizada. Orden lista para despacho.');
      router.push('/operations/logistics/control-center?tab=to-schedule');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo finalizar la preparación.'));
    } finally {
      setSaving(false);
    }
  };

  const printOrder = () => {
    if (!order) return;
    const rows = items
      .map((item) => {
        const required = Math.max(0, item.authorizedQuantity);
        const prepared = Math.max(0, item.preparedQuantity ?? 0);
        const pending = Math.max(0, required - prepared);
        const locSummary = getDisplayLocationSummary(item).label;
        return `<tr>
          <td>${escapeHtml(item.productName)}</td>
          <td>${escapeHtml(item.variantSku)}</td>
          <td>${escapeHtml(locSummary)}</td>
          <td style="text-align:right">${required}</td>
          <td style="text-align:right">${prepared}</td>
          <td style="text-align:right">${pending}</td>
        </tr>`;
      })
      .join('');

    const warehouseLabel = orderWarehouse
      ? orderWarehouse.code
        ? `${orderWarehouse.city ?? orderWarehouse.name ?? orderWarehouse.code} — ${orderWarehouse.code}`
        : orderWarehouse.name || 'Sin asignar'
      : order.warehouseCode
        ? `${order.warehouseCity ?? order.warehouseName ?? order.warehouseCode} — ${order.warehouseCode}`
        : 'Sin asignar';

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(
      order.code
    )}</title><style>
      body{font-family:system-ui,sans-serif;padding:32px;color:#111827}
      h1{font-size:20px;margin:0 0 4px}
      .muted{color:#6b7280;font-size:12px}
      .box{border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:16px 0;font-size:13px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{padding:8px;border-bottom:1px solid #e5e7eb;text-align:left}
      th{background:#f9fafb;text-transform:uppercase;font-size:10px}
    </style></head><body>
      <h1>Orden ${escapeHtml(order.code)}</h1>
      <p class="muted">${escapeHtml(order.orderNumber)} · ${escapeHtml(order.customerName)}</p>
      <div class="box">
        <p><strong>Bodega:</strong> ${escapeHtml(warehouseLabel)}</p>
        <p><strong>Responsable:</strong> ${escapeHtml(order.responsibleName ?? 'Sin asignar')}</p>
        <p><strong>Fecha de entrega:</strong> ${
          order.toBeArranged ? 'Por coordinar' : escapeHtml(formatDate(order.deliveryDate))
        }</p>
        <p><strong>Progreso:</strong> ${metrics.totalPrepared}/${metrics.totalRequired} unidades (${metrics.progressPercent}%)</p>
      </div>
      <table><thead><tr><th>Producto</th><th>SKU</th><th>Ubicación</th><th>Requerido</th><th>Preparado</th><th>Pendiente</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </body></html>`;

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      toast.error('El navegador bloqueó la ventana de impresión.');
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-[1600px] items-center justify-center py-24 text-sm text-gray-500 dark:text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Cargando orden de preparación...
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="mx-auto max-w-[1600px] space-y-4">
        <div className="flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <Package className="mb-3 h-8 w-8 text-gray-300 dark:text-slate-600" />
          <h1 className="text-base font-semibold text-gray-900 dark:text-slate-100">
            Orden de preparación no encontrada
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            No encontramos la orden solicitada en la empresa activa.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push('/operations/warehouse/picking')}
            className="mt-4 gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a picking
          </Button>
        </div>
      </div>
    );
  }

  const orderStatusMeta = ORDER_STATUS_META[order.status];
  const OrderStatusIcon = orderStatusMeta.icon;
  const codeWithoutHash = order.code.replace(/^#/, '');
  const isPendingOrder = order.status === 'PENDING';
  const isReadyOrder = order.status === 'READY';
  const canEditPreparation = !isPendingOrder && !isReadyOrder;
  const canFinish =
    canEditPreparation &&
    metrics.totalRequired > 0 &&
    metrics.totalPrepared >= metrics.totalRequired;
  const warehouseDisplay = orderWarehouse
    ? orderWarehouse.code
      ? `${orderWarehouse.city ?? orderWarehouse.name ?? orderWarehouse.code} — ${orderWarehouse.code}`
      : orderWarehouse.name || 'Sin asignar'
    : order.warehouseCode
      ? `${order.warehouseCity ?? order.warehouseName ?? order.warehouseCode} — ${order.warehouseCode}`
      : 'Sin asignar';

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      {/* Breadcrumbs */}
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
        <Link href="/" className="hover:text-gray-600 dark:hover:text-slate-300">
          Inicio
        </Link>
        <span>/</span>
        <Link
          href="/operations/warehouse/inventory"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Bodega
        </Link>
        <span>/</span>
        <Link
          href="/operations/warehouse/picking"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Picking
        </Link>
        <span>/</span>
        <span className="font-medium text-gray-700 dark:text-slate-200">
          {codeWithoutHash}
        </span>
      </nav>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-slate-100">
            Orden {order.code}
          </h1>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
            {order.orderNumber && order.orderNumber !== '—' ? (
              <Link
                href={`/operations/orders/${encodeURIComponent(order.orderNumber)}`}
                className="font-medium text-gray-600 hover:text-blue-600 hover:underline dark:text-slate-300 dark:hover:text-blue-400"
              >
                {order.orderNumber}
              </Link>
            ) : (
              'Sin pedido'
            )}{' '}
            · {order.customerName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={printOrder}
            className="h-9 gap-2 rounded-lg border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Printer className="h-4 w-4 text-gray-500 dark:text-slate-400" />
            Imprimir orden
          </Button>

          {isPendingOrder ? (
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleStartPreparation()}
              className="h-10 gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Iniciar preparación
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!canFinish || saving}
              onClick={() => void handleFinishPreparation()}
              className={cn(
                'h-10 gap-2 rounded-lg px-4 text-sm font-medium shadow-sm',
                canFinish
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'bg-blue-600/50 text-white hover:bg-blue-600/50'
              )}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {isReadyOrder ? 'Preparación finalizada' : 'Finalizar preparación'}
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Más acciones"
                className="h-9 w-9 rounded-lg border-gray-200 bg-white text-gray-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => setAssignOpen(true)}>
                <UserRound className="mr-2 h-4 w-4 text-gray-500" />
                Asignar responsable
              </DropdownMenuItem>
              {order.orderNumber && order.orderNumber !== '—' && (
                <DropdownMenuItem
                  onClick={() =>
                    router.push(
                      `/operations/orders/${encodeURIComponent(order.orderNumber)}`
                    )
                  }
                >
                  <ExternalLink className="mr-2 h-4 w-4 text-gray-500" />
                  Ver pedido comercial
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() =>
                  router.push(
                    `/operations/warehouse/movements?search=${encodeURIComponent(
                      order.orderNumber
                    )}`
                  )
                }
              >
                <History className="mr-2 h-4 w-4 text-gray-500" />
                Ver historial
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Metadata bar */}
      <div className="grid grid-cols-1 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm shadow-sm sm:grid-cols-2 sm:divide-y-0 lg:flex lg:flex-wrap lg:items-center lg:gap-x-6 lg:divide-x dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-1.5 py-1.5 lg:py-0">
          <span className="text-gray-400 dark:text-slate-500">Bodega:</span>
          <span className="font-semibold text-gray-800 dark:text-slate-200">
            {warehouseDisplay}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAssignOpen(true)}
          className="flex items-center gap-1.5 py-1.5 text-left hover:text-blue-600 lg:pl-6 lg:py-0 dark:hover:text-blue-400"
        >
          <span className="text-gray-400 dark:text-slate-500">Responsable:</span>
          <span className="font-semibold text-gray-800 dark:text-slate-200">
            {order.responsibleName ?? 'Sin asignar'}
          </span>
        </button>

        <div className="flex items-center gap-1.5 py-1.5 lg:pl-6 lg:py-0">
          <span className="text-gray-400 dark:text-slate-500">Fecha de entrega:</span>
          <span className="font-semibold text-gray-800 dark:text-slate-200">
            {order.toBeArranged ? 'Por coordinar' : formatDate(order.deliveryDate)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 py-1.5 lg:pl-6 lg:py-0">
          <span className="text-gray-400 dark:text-slate-500">Estado:</span>
          <span
            className={cn(
              'inline-flex items-center gap-1 font-semibold',
              orderStatusMeta.className
            )}
          >
            <OrderStatusIcon className="h-3.5 w-3.5" />
            {orderStatusMeta.label}
          </span>
        </div>
      </div>

      {isPendingOrder && (
        <div className="flex flex-wrap items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <Lock className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Preparación pendiente de inicio
            </p>
            <p className="mt-0.5 text-xs">
              Esta orden todavía no está activa. Pulsa{' '}
              <span className="font-semibold">Iniciar preparación</span> para
              asignarla al jefe de bodega, habilitar el registro de unidades,
              el escaneo de códigos y el reporte de incidencias.
            </p>
          </div>
        </div>
      )}

      {isReadyOrder && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <p className="font-medium">
            Preparación finalizada. La orden está lista para despacho y ya no
            admite modificaciones.
          </p>
        </div>
      )}

      {/* 4 KPI cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
              Productos
            </p>
            <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-slate-100">
              {numberFormatter.format(metrics.productsCount)}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <ClipboardCheck className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
              Unidades requeridas
            </p>
            <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-slate-100">
              {numberFormatter.format(metrics.totalRequired)}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <ListChecks className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
              Unidades preparadas
            </p>
            <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-slate-100">
              {numberFormatter.format(metrics.totalPrepared)}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
              Unidades pendientes
            </p>
            <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-slate-100">
              {numberFormatter.format(metrics.totalPending)}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <Clock className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="rounded-xl border border-gray-200 bg-white px-5 py-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-gray-600 dark:text-slate-300">
            {numberFormatter.format(metrics.totalPrepared)}/
            {numberFormatter.format(metrics.totalRequired)} unidades preparadas
          </span>
          <span className="font-semibold text-gray-900 dark:text-slate-100">
            {metrics.progressPercent}%
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              metrics.progressPercent >= 100 ? 'bg-emerald-500' : 'bg-blue-600'
            )}
            style={{ width: `${metrics.progressPercent}%` }}
          />
        </div>
      </div>

      {/* Products to prepare card */}
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">
            Productos por preparar
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por producto o SKU..."
                className="h-9 w-56 rounded-lg pl-9 text-xs sm:w-64"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as ItemFilterStatus)}
            >
              <SelectTrigger className="h-9 w-44 rounded-lg text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="PENDING">Pendiente</SelectItem>
                <SelectItem value="IN_PROGRESS">En preparación</SelectItem>
                <SelectItem value="COMPLETED">Completado</SelectItem>
                <SelectItem value="INCIDENT">Con incidencia</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              onClick={() => setScanOpen(true)}
              disabled={!canEditPreparation || saving}
              title={
                !canEditPreparation
                  ? isPendingOrder
                    ? 'Inicia la preparación para escanear códigos.'
                    : 'La preparación ya fue finalizada.'
                  : undefined
              }
              className="h-10 gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ScanBarcode className="h-4 w-4" />
              Escanear código
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 bg-gray-50/70 text-sm uppercase tracking-wider text-gray-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="w-10 px-3 py-3" />
                <th className="px-4 py-3 text-left font-medium">Producto</th>
                <th className="px-4 py-3 text-left font-medium">Ubicación</th>
                <th className="px-4 py-3 text-right font-medium">Requerido</th>
                <th className="px-4 py-3 text-right font-medium">Preparado</th>
                <th className="px-4 py-3 text-right font-medium">Pendiente</th>
                <th className="px-4 py-3 text-left font-medium">Estado</th>
                <th className="w-14 px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-gray-500 dark:text-slate-400"
                  >
                    No hay productos que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const key = getItemKey(item);
                  const isExpanded = expandedKeys.includes(key);
                  const required = Math.max(0, item.authorizedQuantity);
                  const prepared = Math.max(0, item.preparedQuantity ?? 0);
                  const pending = Math.max(0, required - prepared);
                  const itemStatus = getItemStatus(item);
                  const statusMeta = ITEM_STATUS_META[itemStatus];
                  const StatusIcon = statusMeta.icon;
                  const locationSummary = getDisplayLocationSummary(item);
                  const breakdownRows = getLocationBreakdown(item);
                  const totalAssigned = breakdownRows.reduce(
                    (sum, row) => sum + row.assigned,
                    0
                  );
                  const totalLocPrepared = breakdownRows.reduce(
                    (sum, row) => sum + row.prepared,
                    0
                  );
                  const totalLocPending = breakdownRows.reduce(
                    (sum, row) => sum + row.pending,
                    0
                  );

                  return (
                    <Fragment key={key}>
                      <tr
                        onClick={() => toggleExpand(key)}
                        className="cursor-pointer transition-colors hover:bg-gray-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-3 py-3.5 text-center">
                          <ChevronRight
                            className={cn(
                              'mx-auto h-4 w-4 text-gray-400 transition-transform',
                              isExpanded && 'rotate-90 text-blue-600 dark:text-blue-400'
                            )}
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <ProductThumbnail
                              src={item.imageUrl}
                              alt={item.productName}
                              size="sm"
                              className="rounded-lg border border-gray-200 dark:border-slate-700"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                                {item.productName}
                              </p>
                              <p className="mt-0.5 font-mono text-sm text-gray-500 dark:text-slate-400">
                                {item.variantSku || 'Sin SKU'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              'text-xs',
                              locationSummary.isEmpty
                                ? 'text-gray-400 dark:text-slate-500'
                                : locationSummary.isMulti
                                  ? 'font-medium text-gray-800 dark:text-slate-200'
                                  : 'font-mono font-medium text-gray-800 dark:text-slate-200'
                            )}
                          >
                            {locationSummary.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs font-semibold text-gray-900 dark:text-slate-100">
                          {numberFormatter.format(required)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs font-semibold text-gray-900 dark:text-slate-100">
                          {numberFormatter.format(prepared)}
                        </td>
                        <td
                          className={cn(
                            'px-4 py-3.5 text-right text-xs font-semibold',
                            pending > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-gray-400 dark:text-slate-500'
                          )}
                        >
                          {numberFormatter.format(pending)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium',
                              statusMeta.className
                            )}
                          >
                            <StatusIcon className="h-3.5 w-3.5" />
                            {statusMeta.label}
                          </span>
                        </td>
                        <td
                          className="px-3 py-3.5 text-right"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Acciones de ${item.productName}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <DropdownMenuItem
                                disabled={!canEditPreparation}
                                onClick={() => ensureExpanded(key)}
                              >
                                <ClipboardCheck className="mr-2 h-4 w-4 text-gray-500" />
                                Registrar preparación
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setLocationsTarget(item)}>
                                <MapPin className="mr-2 h-4 w-4 text-gray-500" />
                                Consultar ubicaciones
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={!canEditPreparation}
                                onClick={() => openIncidentDialog(item)}
                              >
                                <AlertTriangle className="mr-2 h-4 w-4 text-gray-500" />
                                Reportar incidencia
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setHistoryTarget(item)}>
                                <History className="mr-2 h-4 w-4 text-gray-500" />
                                Ver historial
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                          <td colSpan={8} className="py-4 pl-12 pr-6">
                            <p className="mb-2.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                              Preparación por ubicación
                            </p>

                            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                              <table className="w-full text-xs">
                                <thead className="border-b border-gray-100 bg-gray-50/80 text-xs uppercase tracking-wider text-gray-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                                  <tr>
                                    <th className="px-4 py-2.5 text-left font-medium">
                                      Ubicación física
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-medium">
                                      Asignadas
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-medium">
                                      Preparadas
                                    </th>
                                    <th className="px-3 py-2.5 text-right font-medium">
                                      Pendientes
                                    </th>
                                    <th className="py-2.5 pl-6 pr-3 text-left font-medium">
                                      Registrar unidades
                                    </th>
                                    <th className="px-4 py-2.5 text-right font-medium">
                                      Acción
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                                  {breakdownRows.map((row) => {
                                    const inputKey = `${key}:${row.locationId}`;
                                    const rawInput = locationInputs[inputKey] ?? '0';
                                    const parsedQty = Math.trunc(Number(rawInput));
                                    const canConfirm =
                                      canEditPreparation &&
                                      !saving &&
                                      row.pending > 0 &&
                                      Number.isFinite(parsedQty) &&
                                      parsedQty > 0 &&
                                      parsedQty <= row.pending;

                                    return (
                                      <tr key={row.locationId}>
                                        <td className="px-4 py-2.5">
                                          {row.isRealLocation ? (
                                            <Link
                                              href={`/operations/warehouse/locations/${encodeURIComponent(
                                                row.locationId
                                              )}`}
                                              className="font-mono font-semibold text-gray-800 hover:text-blue-600 hover:underline dark:text-slate-200 dark:hover:text-blue-400"
                                            >
                                              {row.code}
                                            </Link>
                                          ) : (
                                            <span className="font-medium text-amber-700 dark:text-amber-400">
                                              Sin ubicación
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2.5 text-right font-medium text-gray-700 dark:text-slate-300">
                                          {numberFormatter.format(row.assigned)}
                                        </td>
                                        <td className="px-3 py-2.5 text-right font-medium text-gray-700 dark:text-slate-300">
                                          {numberFormatter.format(row.prepared)}
                                        </td>
                                        <td
                                          className={cn(
                                            'px-3 py-2.5 text-right font-semibold',
                                            row.pending > 0
                                              ? 'text-amber-600 dark:text-amber-400'
                                              : 'text-gray-400 dark:text-slate-500'
                                          )}
                                        >
                                          {numberFormatter.format(row.pending)}
                                        </td>
                                        <td className="py-2 pl-6 pr-3">
                                          <div className="flex items-center gap-2">
                                            <input
                                              type="number"
                                              min={0}
                                              max={row.pending}
                                              disabled={
                                                !canEditPreparation ||
                                                row.pending === 0 ||
                                                saving
                                              }
                                              value={row.pending === 0 ? '0' : rawInput}
                                              onChange={(event) =>
                                                setLocationInputs((prev) => ({
                                                  ...prev,
                                                  [inputKey]: event.target.value,
                                                }))
                                              }
                                              onKeyDown={(event) => {
                                                if (event.key === 'Enter' && canConfirm) {
                                                  event.preventDefault();
                                                  void handleConfirmLocationUnits(
                                                    item,
                                                    row,
                                                    parsedQty
                                                  );
                                                }
                                              }}
                                              aria-label={`Unidades a registrar en ${row.code}`}
                                              className="h-8 w-16 rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-800/50 dark:disabled:text-slate-500"
                                            />
                                            <span className="text-xs text-gray-500 dark:text-slate-400">
                                              uds.
                                            </span>
                                          </div>
                                        </td>
                                        <td className="px-4 py-2 text-right">
                                          <Button
                                            type="button"
                                            size="sm"
                                            disabled={!canConfirm}
                                            onClick={() =>
                                              void handleConfirmLocationUnits(
                                                item,
                                                row,
                                                parsedQty
                                              )
                                            }
                                            className={cn(
                                              'h-8 rounded-lg px-3.5 text-xs font-medium shadow-none',
                                              canConfirm
                                                ? 'bg-blue-600 text-white hover:bg-blue-700'
                                                : 'bg-gray-200 text-gray-400 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-500'
                                            )}
                                          >
                                            Confirmar
                                          </Button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                                <tfoot className="border-t border-gray-200 bg-gray-50/70 dark:border-slate-700 dark:bg-slate-800/50">
                                  <tr>
                                    <td className="px-4 py-2.5 text-sm font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                                      Total
                                    </td>
                                    <td className="px-3 py-2.5 text-right text-xs font-semibold text-gray-900 dark:text-slate-100">
                                      {numberFormatter.format(totalAssigned)}
                                    </td>
                                    <td className="px-3 py-2.5 text-right text-xs font-semibold text-gray-900 dark:text-slate-100">
                                      {numberFormatter.format(totalLocPrepared)}
                                    </td>
                                    <td
                                      className={cn(
                                        'px-3 py-2.5 text-right text-xs font-semibold',
                                        totalLocPending > 0
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-gray-400 dark:text-slate-500'
                                      )}
                                    >
                                      {numberFormatter.format(totalLocPending)}
                                    </td>
                                    <td className="py-2.5 pl-6 pr-3" />
                                    <td className="px-4 py-2.5" />
                                  </tr>
                                </tfoot>
                              </table>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-gray-500 dark:text-slate-400">
                              <button
                                type="button"
                                disabled={!canEditPreparation}
                                onClick={() => openIncidentDialog(item)}
                                className="inline-flex items-center gap-1.5 font-medium hover:text-amber-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-current dark:hover:text-amber-400"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Reportar incidencia
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryTarget(item)}
                                className="inline-flex items-center gap-1.5 font-medium hover:text-blue-600 dark:hover:text-blue-400"
                              >
                                <History className="h-3.5 w-3.5" />
                                Ver historial
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {order.notes && order.notes.trim() && (
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Notas e incidencias
          </h3>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-gray-700 dark:text-slate-300">
            {order.notes}
          </pre>
        </div>
      )}

      {/* Assign Responsible Dialog */}
      <PreparationAssignDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        order={order}
        users={usersQuery.data ?? []}
        isLoading={usersQuery.isLoading}
        onSave={(user) => void handleAssign(user)}
      />

      {/* Consult Locations Dialog */}
      <Dialog
        open={Boolean(locationsTarget)}
        onOpenChange={(open) => {
          if (!open) setLocationsTarget(null);
        }}
      >
        <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-full sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b border-gray-100 px-6 py-5 pr-12 text-left dark:border-slate-800">
            <DialogTitle className="text-xl">Consultar ubicaciones</DialogTitle>
            <DialogDescription className="text-sm">
              {warehouseDisplay}
            </DialogDescription>
          </DialogHeader>

          {locationsTarget && (() => {
            const matches = getLocationsForSku(locationsTarget.variantSku);
            const breakdown = getLocationBreakdown(locationsTarget);
            const breakdownMap = new Map(
              breakdown.map((row) => [row.locationId, row])
            );
            const rows: Array<{
              locationId: string;
              code: string;
              name: string;
              stock: number;
              assigned: number;
              pending: number;
              isReal: boolean;
            }> = matches.map((match) => {
              const row = breakdownMap.get(match.locationId);
              return {
                locationId: match.locationId,
                code: match.code,
                name: match.meta || match.name,
                stock: match.physical,
                assigned: row?.assigned ?? 0,
                pending: row?.pending ?? 0,
                isReal: true,
              };
            });
            for (const row of breakdown) {
              if (rows.some((item) => item.locationId === row.locationId)) {
                continue;
              }
              if (!row.isRealLocation && row.assigned === 0) {
                continue;
              }
              rows.push({
                locationId: row.locationId,
                code: row.code,
                name: row.isRealLocation ? '' : 'Sin ubicación asignada',
                stock: 0,
                assigned: row.assigned,
                pending: row.pending,
                isReal: row.isRealLocation,
              });
            }
            const totalStock = rows.reduce((sum, row) => sum + row.stock, 0);
            const totalAssigned = rows.reduce(
              (sum, row) => sum + row.assigned,
              0
            );
            const totalPending = rows.reduce(
              (sum, row) => sum + row.pending,
              0
            );

            return (
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 p-4 dark:border-slate-700">
                  <div className="flex min-w-0 items-center gap-3">
                    <ProductThumbnail
                      src={locationsTarget.imageUrl}
                      alt={locationsTarget.productName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                        {locationsTarget.productName}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-slate-400">
                        SKU: {locationsTarget.variantSku}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 text-sm text-gray-500 dark:text-slate-400">
                    Orden de preparación:{' '}
                    <span className="font-mono font-semibold text-gray-900 dark:text-slate-100">
                      {order.code}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-gray-200 px-4 py-3 dark:border-slate-700">
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Stock físico
                    </p>
                    <p className="mt-1 text-2xl font-semibold text-gray-900 dark:text-slate-100">
                      {numberFormatter.format(totalStock)}{' '}
                      <span className="text-sm font-medium text-gray-400">
                        unidades
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-3 dark:border-blue-500/30 dark:bg-blue-500/10">
                    <p className="text-xs text-blue-700 dark:text-blue-300">
                      Asignadas a esta OP
                    </p>
                    <p className="mt-1 text-2xl font-semibold text-blue-700 dark:text-blue-200">
                      {numberFormatter.format(totalAssigned)}{' '}
                      <span className="text-sm font-medium">unidades</span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      Por recoger
                    </p>
                    <p className="mt-1 text-2xl font-semibold text-amber-700 dark:text-amber-200">
                      {numberFormatter.format(totalPending)}{' '}
                      <span className="text-sm font-medium">unidades</span>
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                    Ubicaciones en bodega
                  </h3>
                  <div className="mt-2 overflow-hidden rounded-xl border border-gray-200 dark:border-slate-700">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-sm">
                        <thead className="border-b border-gray-100 bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                          <tr>
                            <th className="px-4 py-2.5 text-left font-medium">
                              Ubicación física
                            </th>
                            <th className="px-4 py-2.5 text-right font-medium">
                              Stock físico
                            </th>
                            <th className="px-4 py-2.5 text-right font-medium">
                              Asignadas a esta OP
                            </th>
                            <th className="px-4 py-2.5 text-right font-medium">
                              Por recoger
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                          {rows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-4 py-8 text-center text-sm text-gray-500 dark:text-slate-400"
                              >
                                No se encontraron ubicaciones con existencias
                                para este SKU.
                              </td>
                            </tr>
                          ) : (
                            rows.map((row) => (
                              <tr key={row.locationId}>
                                <td className="px-4 py-3">
                                  <div className="flex items-start gap-2">
                                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                                    <div className="min-w-0">
                                      {row.isReal ? (
                                        <Link
                                          href={`/operations/warehouse/locations/${encodeURIComponent(
                                            row.locationId
                                          )}`}
                                          className="font-mono text-sm font-semibold text-gray-800 hover:text-blue-600 hover:underline dark:text-slate-200 dark:hover:text-blue-400"
                                        >
                                          {row.code}
                                        </Link>
                                      ) : (
                                        <span className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                                          {row.code}
                                        </span>
                                      )}
                                      <p
                                        className={cn(
                                          'mt-0.5 text-xs',
                                          row.assigned > 0
                                            ? 'font-medium text-blue-600 dark:text-blue-400'
                                            : 'text-gray-400 dark:text-slate-500'
                                        )}
                                      >
                                        {row.assigned > 0
                                          ? 'Asignada a esta OP'
                                          : 'Sin asignar a esta OP'}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right text-sm font-medium text-gray-800 dark:text-slate-200">
                                  {numberFormatter.format(row.stock)}
                                </td>
                                <td className="px-4 py-3 text-right text-sm text-gray-700 dark:text-slate-300">
                                  {numberFormatter.format(row.assigned)}
                                </td>
                                <td
                                  className={cn(
                                    'px-4 py-3 text-right text-sm font-semibold',
                                    row.pending > 0
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-gray-400 dark:text-slate-500'
                                  )}
                                >
                                  {numberFormatter.format(row.pending)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        {rows.length > 0 && (
                          <tfoot className="border-t border-gray-200 bg-gray-50/70 font-semibold dark:border-slate-700 dark:bg-slate-800/50">
                            <tr>
                              <td className="px-4 py-3 text-sm text-gray-900 dark:text-slate-100">
                                Total
                              </td>
                              <td className="px-4 py-3 text-right text-sm text-gray-900 dark:text-slate-100">
                                {numberFormatter.format(totalStock)}
                              </td>
                              <td className="px-4 py-3 text-right text-sm text-gray-900 dark:text-slate-100">
                                {numberFormatter.format(totalAssigned)}
                              </td>
                              <td className="px-4 py-3 text-right text-sm text-amber-700 dark:text-amber-300">
                                {numberFormatter.format(totalPending)}
                              </td>
                            </tr>
                          </tfoot>
                        )}
                      </table>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-gray-500 dark:text-slate-400">
                  Esta consulta no modifica las ubicaciones asignadas ni las
                  cantidades de inventario.
                </p>
              </div>
            );
          })()}

          <DialogFooter className="shrink-0 border-t border-gray-100 px-6 py-4 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLocationsTarget(null)}
              className="h-10 text-sm"
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Incident Sheet */}
      <PreparationIncidentSheet
        open={Boolean(incidentTarget)}
        onOpenChange={(open) => {
          if (!open) setIncidentTarget(null);
        }}
        order={order}
        warehouseDisplay={warehouseDisplay}
        item={incidentTarget}
        breakdownRows={incidentTarget ? getLocationBreakdown(incidentTarget) : []}
        submitting={saving}
        onSubmit={handleSubmitIncident}
      />

      {/* Preparation History Dialog */}
      <PreparationHistoryDialog
        open={Boolean(historyTarget)}
        onOpenChange={(open) => {
          if (!open) setHistoryTarget(null);
        }}
        order={order}
        warehouseDisplay={warehouseDisplay}
        item={historyTarget}
        breakdownRows={historyTarget ? getLocationBreakdown(historyTarget) : []}
        recordedEvents={
          historyTarget ? (activityMap[getItemKey(historyTarget)] ?? []) : []
        }
      />

      {/* Scan Camera / Barcode / QR Dialog */}
      <PreparationScanDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        order={order}
        items={items}
        locations={locations}
        getLocationBreakdown={getLocationBreakdown}
        saving={saving}
        onConfirmUnits={handleConfirmLocationUnits}
        onLocateItem={(item) => {
          setSearch(item.variantSku || item.productName);
          setStatusFilter('all');
          ensureExpanded(getItemKey(item));
          setScanOpen(false);
        }}
      />
    </div>
  );
}
