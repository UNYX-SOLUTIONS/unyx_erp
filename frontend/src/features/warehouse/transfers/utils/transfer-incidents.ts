// frontend/src/features/warehouse/transfers/utils/transfer-incidents.ts

import type {
  TransferIncidentResolutionType,
  TransferIncidentType,
  WarehouseTransfer,
} from '../types/transfer.types';

export const DAMAGED_INCIDENT_LOCATION = 'Zona de productos no disponibles';

export const TRANSFER_INCIDENT_TYPE_LABEL: Record<TransferIncidentType, string> =
  {
    DAMAGED: 'Producto dañado',
    MISSING: 'Unidades faltantes',
  };

export const TRANSFER_INCIDENT_RESOLUTION_LABEL: Record<
  TransferIncidentResolutionType,
  string
> = {
  RECOVER: 'Unidades recuperadas',
  WRITE_OFF: 'Unidades dadas de baja',
  RECEIVE_LATER: 'Recepción posterior',
  CANCEL: 'Faltante cancelado',
};

export function formatUnits(value: number): string {
  return `${value} ${value === 1 ? 'unidad' : 'unidades'}`;
}

export function totalSentUnits(transfer: WarehouseTransfer): number {
  return transfer.items.reduce((sum, item) => sum + item.sent, 0);
}

export function totalReceivedUnits(transfer: WarehouseTransfer): number {
  return transfer.items.reduce((sum, item) => sum + item.received, 0);
}

export function computeOrderDeficit(transfer: WarehouseTransfer): number {
  const sent = totalSentUnits(transfer);
  const unavailability = transfer.incidents
    .filter(
      (incident) =>
        incident.type === 'DAMAGED' &&
        (incident.status === 'PENDING' ||
          incident.resolution?.type === 'WRITE_OFF')
    )
    .reduce((sum, incident) => sum + incident.affected, 0);
  const apt = totalReceivedUnits(transfer) - unavailability;
  return Math.max(0, sent - apt);
}

export function pendingIncidentsCount(transfer: WarehouseTransfer): number {
  return transfer.incidents.filter((incident) => incident.status === 'PENDING')
    .length;
}
