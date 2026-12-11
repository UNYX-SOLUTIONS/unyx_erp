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

export interface WarehouseTransfer {
  id: string;
  code: string;
  orderNumber: string | null;
  type: TransferType;
  status: TransferStatus;
  source: TransferWarehouse;
  destination: TransferWarehouse;
  requestDate: string;
  shipDate: string | null;
  estimatedArrivalDate: string | null;
  arrivalDate: string | null;
  arrivalTime: string | null;
  transporter: TransferTransporter | null;
  guide: TransferGuide | null;
  inboundDocument: TransferInboundDocument | null;
  reception: TransferReception | null;
  items: TransferItem[];
  notes: string;
  createdAt: string;
}
