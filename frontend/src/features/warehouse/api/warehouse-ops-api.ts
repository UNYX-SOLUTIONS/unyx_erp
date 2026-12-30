import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type { InventoryCount, CreateCountInput } from '../counts/types/inventory-count.types';
import type {
  InventoryLocalReservation,
  InventoryMovement,
} from '../inventory/types/inventory.types';
import type {
  BoxType,
  BoxTypeInput,
  CreateLocationPackageInput,
  LocationFormInput,
  WarehouseLocationItem,
} from '../locations/types/warehouse-location.types';
import type { RackMeta } from '../locations/utils/rack-meta';
import type { PreparationOrder } from '../preparation/types/preparation.types';
import type {
  CreateTransferInput,
  TransferIncidentResolutionInput,
  TransferReception,
  UpdateTransferPayload,
  WarehouseTransfer,
} from '../transfers/types/transfer.types';

export interface ContificoStatusResponse {
  configured: boolean;
  connected: boolean;
  warehousesCount: number;
  message: string;
}

export interface ContificoProductStockResponse {
  contificoProductId: string | null;
  sku: string;
  found: boolean;
  items: Array<{
    contificoWarehouseId: string;
    warehouseId: string | null;
    warehouseCode: string | null;
    warehouseName: string;
    quantity: number;
  }>;
}

export interface InventoryStatePayload {
  distributions: Record<string, Record<string, number>>;
  unavailable?: Record<string, Record<string, number>>;
  movements: InventoryMovement[];
  reservations: InventoryLocalReservation[];
}

export const warehouseOpsApi = {
  // ==================== Secciones ====================
  listLocations: async () => {
    const response = await apiClient.get<ApiResponse<WarehouseLocationItem[]>>(
      '/api/v1/warehouses/locations'
    );
    return response.data.data;
  },

  getLocationByQrCode: async (code: string) => {
    const response = await apiClient.get<ApiResponse<WarehouseLocationItem>>(
      `/api/v1/warehouses/locations/scan/${encodeURIComponent(code)}`
    );
    return response.data.data;
  },

  createLocation: async (input: LocationFormInput & { warehouseId?: string }) => {
    const response = await apiClient.post<ApiResponse<WarehouseLocationItem>>(
      '/api/v1/warehouses/locations',
      input
    );
    return response.data.data;
  },

  updateLocation: async (
    id: string,
    input: Partial<LocationFormInput> & { warehouseId?: string }
  ) => {
    const response = await apiClient.patch<ApiResponse<WarehouseLocationItem>>(
      `/api/v1/warehouses/locations/${encodeURIComponent(id)}`,
      input
    );
    return response.data.data;
  },

  deactivateLocation: async (id: string, reason: string) => {
    const response = await apiClient.post<ApiResponse<WarehouseLocationItem>>(
      `/api/v1/warehouses/locations/${encodeURIComponent(id)}/deactivate`,
      { reason }
    );
    return response.data.data;
  },

  reactivateLocation: async (id: string, reason: string) => {
    const response = await apiClient.post<ApiResponse<WarehouseLocationItem>>(
      `/api/v1/warehouses/locations/${encodeURIComponent(id)}/reactivate`,
      { reason }
    );
    return response.data.data;
  },

  // ==================== DISTRIBUCIÓN / LAYOUT ====================
  getWarehouseLayout: async () => {
    const response = await apiClient.get<
      ApiResponse<{ racks: Record<string, RackMeta> }>
    >('/api/v1/warehouses/locations/layout');
    return response.data.data;
  },

  saveWarehouseLayout: async (input: {
    warehouseCode: string;
    warehouseId?: string;
    racks: RackMeta[];
  }) => {
    const response = await apiClient.put<
      ApiResponse<{ racks: Record<string, RackMeta> }>
    >('/api/v1/warehouses/locations/layout', input);
    return response.data.data;
  },

  // ==================== TIPOS DE CAJAS ====================
  listBoxTypes: async () => {
    const response = await apiClient.get<ApiResponse<BoxType[]>>(
      '/api/v1/warehouses/box-types'
    );
    return response.data.data;
  },

  createBoxType: async (input: BoxTypeInput) => {
    const response = await apiClient.post<ApiResponse<BoxType>>(
      '/api/v1/warehouses/box-types',
      input
    );
    return response.data.data;
  },

  updateBoxType: async (id: string, input: Partial<BoxTypeInput>) => {
    const response = await apiClient.patch<ApiResponse<BoxType>>(
      `/api/v1/warehouses/box-types/${encodeURIComponent(id)}`,
      input
    );
    return response.data.data;
  },

  deleteBoxType: async (id: string) => {
    const response = await apiClient.delete<ApiResponse<{ id: string }>>(
      `/api/v1/warehouses/box-types/${encodeURIComponent(id)}`
    );
    return response.data.data;
  },

  // ==================== PAQUETES / EMBALAJES ====================
  addLocationPackage: async (
    locationId: string,
    input: CreateLocationPackageInput
  ) => {
    const response = await apiClient.post<ApiResponse<WarehouseLocationItem>>(
      `/api/v1/warehouses/locations/${encodeURIComponent(locationId)}/packages`,
      input
    );
    return response.data.data;
  },

  updateLocationPackage: async (
    locationId: string,
    packageId: string,
    input: {
      units?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      notes?: string | null;
    }
  ) => {
    const response = await apiClient.patch<ApiResponse<WarehouseLocationItem>>(
      `/api/v1/warehouses/locations/${encodeURIComponent(locationId)}/packages/${encodeURIComponent(packageId)}`,
      input
    );
    return response.data.data;
  },

  deleteLocationPackage: async (locationId: string, packageId: string) => {
    const response = await apiClient.delete<ApiResponse<WarehouseLocationItem>>(
      `/api/v1/warehouses/locations/${encodeURIComponent(locationId)}/packages/${encodeURIComponent(packageId)}`
    );
    return response.data.data;
  },

  // ==================== INVENTARIO Y MOVIMIENTOS ====================
  getInventoryState: async () => {
    const response = await apiClient.get<ApiResponse<InventoryStatePayload>>(
      '/api/v1/warehouses/inventory/state'
    );
    return response.data.data;
  },

  saveDistribution: async (
    variantSku: string,
    payload: {
      variantId?: string;
      productName?: string;
      note?: string;
      allocations: Array<{ warehouseId: string; quantity: number }>;
    }
  ) => {
    const response = await apiClient.put<ApiResponse<InventoryStatePayload>>(
      `/api/v1/warehouses/inventory/distributions/${encodeURIComponent(variantSku)}`,
      payload
    );
    return response.data.data;
  },

  saveLocationsDistribution: async (
    variantSku: string,
    payload: {
      warehouseId: string;
      productName?: string;
      note?: string;
      locations: Array<{ locationId: string; quantity: number }>;
    }
  ) => {
    const response = await apiClient.put<ApiResponse<InventoryStatePayload>>(
      `/api/v1/warehouses/inventory/distributions/${encodeURIComponent(variantSku)}/locations`,
      payload
    );
    return response.data.data;
  },

  createMovement: async (
    input: Omit<InventoryMovement, 'id' | 'responsible' | 'createdAt'> & {
      responsible?: string;
      productSku?: string;
      productName?: string;
      variantName?: string;
      imageUrl?: string | null;
      category?: string | null;
      orderNumber?: string | null;
      originLocationId?: string | null;
      destinationLocationId?: string | null;
      originLocationCode?: string | null;
      destinationLocationCode?: string | null;
    }
  ) => {
    const response = await apiClient.post<ApiResponse<InventoryMovement>>(
      '/api/v1/warehouses/inventory/movements',
      input
    );
    return response.data.data;
  },

  getContificoStatus: async () => {
    const response = await apiClient.get<ApiResponse<ContificoStatusResponse>>(
      '/api/v1/warehouses/contifico/status'
    );
    return response.data.data;
  },

  getContificoProductStock: async (variantSku: string) => {
    const response = await apiClient.get<ApiResponse<ContificoProductStockResponse>>(
      `/api/v1/warehouses/contifico/product-stock/${encodeURIComponent(variantSku)}`
    );
    return response.data.data;
  },

  // ==================== PICKING / PREPARACION ====================
  listPickingOrders: async () => {
    const response = await apiClient.get<ApiResponse<PreparationOrder[]>>(
      '/api/v1/warehouses/picking'
    );
    return response.data.data;
  },

  getPickingOrder: async (id: string) => {
    const response = await apiClient.get<ApiResponse<PreparationOrder>>(
      `/api/v1/warehouses/picking/${encodeURIComponent(id)}`
    );
    return response.data.data;
  },

  syncPickingOrders: async (orders: PreparationOrder[]) => {
    const response = await apiClient.post<ApiResponse<PreparationOrder[]>>(
      '/api/v1/warehouses/picking/sync',
      { orders }
    );
    return response.data.data;
  },

  assignPicking: async (
    id: string,
    payload: {
      responsibleId?: string | null;
      responsibleName?: string | null;
      status?: PreparationOrder['status'];
      preparedUnits?: number;
    }
  ) => {
    const response = await apiClient.patch<ApiResponse<PreparationOrder>>(
      `/api/v1/warehouses/picking/${encodeURIComponent(id)}/assign`,
      payload
    );
    return response.data.data;
  },

  updatePickingItem: async (
    orderId: string,
    itemId: string,
    payload: {
      preparedQuantity?: number;
      missingQuantity?: number;
      locationId?: string | null;
      note?: string;
    }
  ) => {
    const response = await apiClient.patch<ApiResponse<PreparationOrder>>(
      `/api/v1/warehouses/picking/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}`,
      payload
    );
    return response.data.data;
  },

  // ==================== TRANSFERENCIAS ====================
  listTransfers: async () => {
    const response = await apiClient.get<ApiResponse<WarehouseTransfer[]>>(
      '/api/v1/warehouses/transfers'
    );
    return response.data.data;
  },

  createTransfer: async (input: CreateTransferInput) => {
    const response = await apiClient.post<ApiResponse<WarehouseTransfer>>(
      '/api/v1/warehouses/transfers',
      input
    );
    return response.data.data;
  },

  updateTransfer: async (code: string, patch: UpdateTransferPayload) => {
    const response = await apiClient.patch<ApiResponse<WarehouseTransfer>>(
      `/api/v1/warehouses/transfers/${encodeURIComponent(code)}`,
      patch
    );
    return response.data.data;
  },

  syncTransferToContifico: async (code: string) => {
    const response = await apiClient.post<ApiResponse<WarehouseTransfer>>(
      `/api/v1/warehouses/transfers/${encodeURIComponent(code)}/sync-contifico`
    );
    return response.data.data;
  },

  registerReception: async (code: string, reception: TransferReception) => {
    const response = await apiClient.post<ApiResponse<WarehouseTransfer>>(
      `/api/v1/warehouses/transfers/${encodeURIComponent(code)}/reception`,
      reception
    );
    return response.data.data;
  },

  resolveIncident: async (
    code: string,
    incidentId: string,
    resolution: TransferIncidentResolutionInput
  ) => {
    const response = await apiClient.post<ApiResponse<WarehouseTransfer>>(
      `/api/v1/warehouses/transfers/${encodeURIComponent(code)}/incidents/${encodeURIComponent(incidentId)}/resolve`,
      resolution
    );
    return response.data.data;
  },

  // ==================== CONTEOS ====================
  listCounts: async () => {
    const response = await apiClient.get<ApiResponse<InventoryCount[]>>(
      '/api/v1/warehouses/counts'
    );
    return response.data.data;
  },

  createCount: async (input: CreateCountInput) => {
    const response = await apiClient.post<ApiResponse<InventoryCount>>(
      '/api/v1/warehouses/counts',
      input
    );
    return response.data.data;
  },

  updateCount: async (code: string, patch: Partial<InventoryCount>) => {
    const response = await apiClient.patch<ApiResponse<InventoryCount>>(
      `/api/v1/warehouses/counts/${encodeURIComponent(code)}`,
      patch
    );
    return response.data.data;
  },
};
