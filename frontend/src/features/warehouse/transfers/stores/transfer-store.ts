import { create } from 'zustand';
import { toast } from 'sonner';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import { getApiErrorMessage } from '@/lib/utils';
import type {
  CreateTransferInput,
  TransferIncident,
  TransferIncidentResolutionInput,
  TransferReception,
  UpdateTransferPayload,
  WarehouseTransfer,
} from '../types/transfer.types';

interface TransferStoreState {
  transfers: WarehouseTransfer[];
  isLoading: boolean;
  loaded: boolean;
  fetchTransfers: (force?: boolean) => Promise<void>;
  createTransfer: (input: CreateTransferInput) => Promise<WarehouseTransfer>;
  updateTransfer: (code: string, patch: UpdateTransferPayload) => Promise<WarehouseTransfer>;
  syncTransferToContifico: (code: string) => Promise<WarehouseTransfer>;
  registerReception: (code: string, reception: TransferReception) => void;
  resolveIncident: (
    code: string,
    incidentId: string,
    resolution: TransferIncidentResolutionInput
  ) => void;
  reset: () => void;
}

function currentUserName(): string {
  const user = useAuthStore.getState().user;
  if (!user) return 'Usuario';
  return `${user.firstName} ${user.lastName}`.trim() || user.email || 'Usuario';
}

export const useTransferStore = create<TransferStoreState>()((set, get) => ({
  transfers: [],
  isLoading: false,
  loaded: false,
  fetchTransfers: async (force = false) => {
    if (get().isLoading || (get().loaded && !force)) {
      return;
    }
    set({ isLoading: true });
    try {
      const transfers = await warehouseOpsApi.listTransfers();
      set({ transfers, loaded: true });
    } finally {
      set({ isLoading: false });
    }
  },
  createTransfer: async (input) => {
    const created = await warehouseOpsApi.createTransfer(input);
    set((state) => ({ transfers: [created, ...state.transfers], loaded: true }));
    return created;
  },
  updateTransfer: async (code, patch) => {
    try {
      const updated = await warehouseOpsApi.updateTransfer(code, patch);
      set((state) => ({
        transfers: state.transfers.map((transfer) =>
          transfer.code === code ? updated : transfer
        ),
      }));
      return updated;
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo actualizar la transferencia.')
      );
      throw error;
    }
  },
  syncTransferToContifico: async (code) => {
    const updated = await warehouseOpsApi.syncTransferToContifico(code);
    set((state) => ({
      transfers: state.transfers.map((transfer) =>
        transfer.code === code ? updated : transfer
      ),
    }));
    return updated;
  },
  registerReception: (code, reception) => {
    set((state) => ({
      transfers: state.transfers.map((transfer) => {
        if (transfer.code !== code) return transfer;
        const incidents: TransferIncident[] = [];
        let seq = 1;
        for (const receivedItem of reception.items) {
          const item = transfer.items.find((c) => c.id === receivedItem.itemId);
          if (!item) continue;
          if (receivedItem.damaged > 0) {
            incidents.push({
              id: `INC-${String(seq++).padStart(4, '0')}`,
              type: 'DAMAGED',
              itemId: item.id,
              productName: item.productName,
              sku: item.sku,
              imageUrl: item.imageUrl,
              affected: receivedItem.damaged,
              location: 'Zona de productos no disponibles',
              description:
                receivedItem.description || 'Unidades dañadas durante el transporte.',
              evidenceName: receivedItem.evidenceName,
              status: 'PENDING',
              createdAt: reception.receivedAt,
              resolution: null,
            });
          }
          if (receivedItem.missing > 0) {
            incidents.push({
              id: `INC-${String(seq++).padStart(4, '0')}`,
              type: 'MISSING',
              itemId: item.id,
              productName: item.productName,
              sku: item.sku,
              imageUrl: item.imageUrl,
              affected: receivedItem.missing,
              location: null,
              description:
                receivedItem.description || 'Unidades no recibidas en la bodega de destino.',
              evidenceName: receivedItem.evidenceName,
              status: 'PENDING',
              createdAt: reception.receivedAt,
              resolution: null,
            });
          }
        }
        const hasDifferences = incidents.length > 0;
        return {
          ...transfer,
          status: hasDifferences ? 'WITH_DIFFERENCES' : 'COMPLETED',
          reception,
          incidents,
          items: transfer.items.map((item) => {
            const r = reception.items.find((c) => c.itemId === item.id);
            return r ? { ...item, received: r.good } : item;
          }),
        };
      }),
    }));

    void warehouseOpsApi
      .registerReception(code, reception)
      .then((updated) => {
        set((state) => ({
          transfers: state.transfers.map((transfer) =>
            transfer.code === code ? updated : transfer
          ),
        }));
      })
      .catch((error) => {
        toast.error(getApiErrorMessage(error, 'No se pudo registrar la recepción.'));
      });
  },
  resolveIncident: (code, incidentId, resolution) => {
    const actorName = currentUserName();
    set((state) => ({
      transfers: state.transfers.map((transfer) => {
        if (transfer.code !== code) return transfer;
        const resolvedAt = new Date().toISOString();
        const incidents = transfer.incidents.map((candidate) =>
          candidate.id === incidentId
            ? {
                ...candidate,
                status: 'RESOLVED' as const,
                resolution: {
                  ...resolution,
                  resolvedAt,
                  resolvedBy: actorName,
                },
              }
            : candidate
        );
        const allResolved = incidents.every((c) => c.status === 'RESOLVED');
        return {
          ...transfer,
          incidents,
          status: allResolved ? 'COMPLETED' : transfer.status,
        };
      }),
    }));

    void warehouseOpsApi
      .resolveIncident(code, incidentId, resolution)
      .then((updated) => {
        set((state) => ({
          transfers: state.transfers.map((transfer) =>
            transfer.code === code ? updated : transfer
          ),
        }));
      })
      .catch((error) => {
        toast.error(getApiErrorMessage(error, 'No se pudo resolver la incidencia.'));
      });
  },
  reset: () => set({ transfers: [], isLoading: false, loaded: false }),
}));
