// frontend/src/features/warehouse/transfers/types/transfer.types.ts

export type TransferType = 'ORDER' | 'INTERNAL';

export type TransferStatus =
  | 'PENDING'
  | 'PREPARING'
  | 'IN_TRANSIT'
  | 'PENDING_RECEIPT'
  | 'COMPLETED'
  | 'WITH_DIFFERENCES';

export interface TransferWarehouse {
  code: string;
  city: string;
  name: string;
  responsible: string;
}

export interface TransferItem {
  id: string;
  productName: string;
  sku: string;
  originLocation: string;
  requested: number;
  sent: number;
  received: number;
  imageUrl: string | null;
}

export interface TransferGuide {
  number: string;
  date: string;
  status: 'PENDING' | 'AUTHORIZED';
}

export interface TransferInboundDocument {
  number: string;
  date: string;
  status: 'PENDING' | 'RECEIVED';
  kind: 'INITIAL' | 'COMPLEMENTARY';
  units: number;
}

export interface TransferTransporter {
  name: string;
  idNumber: string;
  plate: string;
}

export interface TransferReceptionLocation {
  code: string;
  quantity: number;
}

export interface TransferReceptionItem {
  itemId: string;
  received: number;
  good: number;
  damaged: number;
  missing: number;
  locations: TransferReceptionLocation[];
  description: string;
  evidenceName: string | null;
}

export interface TransferReception {
  items: TransferReceptionItem[];
  receivedAt: string;
  notes: string;
}

export type TransferIncidentType = 'DAMAGED' | 'MISSING';

export type TransferIncidentStatus = 'PENDING' | 'RESOLVED';

export type TransferIncidentResolutionType =
  | 'RECOVER'
  | 'WRITE_OFF'
  | 'RECEIVE_LATER'
  | 'CANCEL';

export interface TransferIncidentResolution {
  type: TransferIncidentResolutionType;
  quantity: number;
  destinationLocation: string | null;
  receivedAt: string | null;
  justification: string;
  evidenceName: string | null;
  resolvedAt: string;
  resolvedBy: string;
}

export type TransferIncidentResolutionInput = Omit<
  TransferIncidentResolution,
  'resolvedAt' | 'resolvedBy'
>;

export interface TransferIncident {
  id: string;
  type: TransferIncidentType;
  itemId: string;
  productName: string;
  sku: string;
  imageUrl: string | null;
  affected: number;
  location: string | null;
  description: string;
  evidenceName: string | null;
  status: TransferIncidentStatus;
  createdAt: string;
  resolution: TransferIncidentResolution | null;
}

export interface TransferContificoSync {
  synced: boolean;
  movementId: string | null;
  movementCode: string | null;
  syncedAt: string | null;
  lastError: string | null;
}

export interface WarehouseTransfer {
  id: string;
  code: string;
  orderNumber: string | null;
  type: TransferType;
  status: TransferStatus;
  sourceWarehouseId?: string;
  destWarehouseId?: string;
  source: TransferWarehouse;
  destination: TransferWarehouse;
  requestDate: string;
  shipDate: string | null;
  estimatedArrivalDate: string | null;
  arrivalDate: string | null;
  arrivalTime: string | null;
  transporter: TransferTransporter | null;
  guide: TransferGuide | null;
  inboundDocuments: TransferInboundDocument[];
  reception: TransferReception | null;
  incidents: TransferIncident[];
  items: TransferItem[];
  notes: string;
  contificoSync?: TransferContificoSync;
  createdAt: string;
}

export interface UpdateTransferPayload {
  status?: TransferStatus;
  source?: TransferWarehouse;
  destination?: TransferWarehouse;
  requestDate?: string;
  shipDate?: string | null;
  estimatedArrivalDate?: string | null;
  arrivalDate?: string | null;
  arrivalTime?: string | null;
  transporter?: TransferTransporter | null;
  guide?: TransferGuide | null;
  inboundDocuments?: TransferInboundDocument[];
  notes?: string;
  items?: Array<{
    id?: string;
    productName: string;
    sku: string;
    originLocation: string;
    requested: number;
    sent?: number;
    imageUrl?: string | null;
  }>;
  syncContifico?: boolean;
}

export interface CreateTransferInput {
  source: TransferWarehouse;
  destination: TransferWarehouse;
  requestDate: string;
  estimatedArrivalDate: string | null;
  notes: string;
  items: Array<{
    productName: string;
    sku: string;
    originLocation: string;
    requested: number;
    imageUrl?: string | null;
  }>;
}
