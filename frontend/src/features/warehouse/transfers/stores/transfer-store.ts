import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  TransferStatus,
  TransferType,
  TransferWarehouse,
  WarehouseTransfer,
} from '../types/transfer.types';

interface TransferStoreState {
  transfers: WarehouseTransfer[];
  updateTransfer: (
    code: string,
    patch: Partial<WarehouseTransfer>
  ) => void;
}

const UIO: TransferWarehouse = {
  code: 'UIO',
  city: 'Quito',
  name: 'Quito',
  responsible: 'Luis Torres',
};

const GYE: TransferWarehouse = {
  code: 'GYE',
  city: 'Guayaquil',
  name: 'Guayaquil',
  responsible: 'Carlos Vera',
};

const CUE: TransferWarehouse = {
  code: 'CUE',
  city: 'Cuenca',
  name: 'Cuenca',
  responsible: 'Andrea Rivera',
};

function guide(number: number, date: string) {
  return {
    number: `001-001-${String(number).padStart(9, '0')}`,
    date,
    status: 'AUTHORIZED' as const,
  };
}

function makeTransfer({
  code,
  orderNumber = null,
  type = 'INTERNAL',
  status,
  source,
  destination,
  requestDate,
  shipDate = null,
  estimatedArrivalDate = null,
  arrivalDate = null,
  arrivalTime = null,
  units,
  received = 0,
  guideNumber,
  transporter = null,
  items,
}: {
  code: string;
  orderNumber?: string | null;
  type?: TransferType;
  status: TransferStatus;
  source: TransferWarehouse;
  destination: TransferWarehouse;
  requestDate: string;
  shipDate?: string | null;
  estimatedArrivalDate?: string | null;
  arrivalDate?: string | null;
  arrivalTime?: string | null;
  units: number;
  received?: number;
  guideNumber?: number;
  transporter?: WarehouseTransfer['transporter'];
  items?: WarehouseTransfer['items'];
}): WarehouseTransfer {
  return {
    id: code,
    code,
    orderNumber,
    type,
    status,
    source,
    destination,
    requestDate,
    shipDate,
    estimatedArrivalDate,
    arrivalDate,
    arrivalTime,
    transporter,
    guide: guideNumber ? guide(guideNumber, shipDate ?? requestDate) : null,
    inboundDocument:
      status === 'COMPLETED' || status === 'WITH_DIFFERENCES'
        ? {
            number: `ING-${code.replace('TRF-', '')}`,
            date: arrivalDate ?? requestDate,
            status: 'RECEIVED',
          }
        : null,
    reception: null,
    items:
      items ??
      [
        {
          id: `${code}-1`,
          productName: 'ADAHIA GRIS',
          sku: 'WR211-G',
          originLocation: 'A01-R02-N01',
          requested: units,
          sent: status === 'PENDING' || status === 'PREPARING' ? 0 : units,
          received,
          imageUrl: null,
        },
      ],
    notes: `Transferencia ${code}`,
    createdAt: `${requestDate}T10:00:00.000Z`,
  };
}

function createSeedTransfers(): WarehouseTransfer[] {
  return [
    makeTransfer({
      code: 'TRF-0085',
      orderNumber: 'PED-1048',
      type: 'ORDER',
      status: 'IN_TRANSIT',
      source: UIO,
      destination: GYE,
      requestDate: '2026-12-09',
      shipDate: '2026-12-10',
      estimatedArrivalDate: '2026-12-11',
      units: 12,
      guideNumber: 85,
      transporter: {
        name: 'Luis Ramírez',
        idNumber: '1718293045',
        plate: 'PBA-1234',
      },
      items: [
        {
          id: 'TRF-0085-1',
          productName: 'ADAHIA GRIS',
          sku: 'WR211-G',
          originLocation: 'A01-R02-N01',
          requested: 8,
          sent: 8,
          received: 0,
          imageUrl: null,
        },
        {
          id: 'TRF-0085-2',
          productName: 'ADRIANA BEIGE',
          sku: 'WR305-B',
          originLocation: 'A02-R01-N02',
          requested: 4,
          sent: 4,
          received: 0,
          imageUrl: null,
        },
      ],
    }),
    makeTransfer({
      code: 'TRF-0084',
      status: 'PENDING',
      source: GYE,
      destination: CUE,
      requestDate: '2026-12-10',
      units: 30,
    }),
    makeTransfer({
      code: 'TRF-0083',
      orderNumber: 'PED-1051',
      type: 'ORDER',
      status: 'PREPARING',
      source: CUE,
      destination: GYE,
      requestDate: '2026-12-09',
      units: 8,
    }),
    makeTransfer({
      code: 'TRF-0082',
      status: 'PENDING_RECEIPT',
      source: GYE,
      destination: UIO,
      requestDate: '2026-12-09',
      shipDate: '2026-12-09',
      estimatedArrivalDate: '2026-12-10',
      arrivalDate: '2026-12-10',
      arrivalTime: '10:30',
      units: 20,
      guideNumber: 82,
      transporter: {
        name: 'Carlos Vera',
        idNumber: '0912345678',
        plate: 'PBC-4421',
      },
    }),
    makeTransfer({
      code: 'TRF-0081',
      orderNumber: 'PED-1039',
      type: 'ORDER',
      status: 'COMPLETED',
      source: UIO,
      destination: GYE,
      requestDate: '2026-12-08',
      shipDate: '2026-12-08',
      estimatedArrivalDate: '2026-12-09',
      arrivalDate: '2026-12-09',
      arrivalTime: '09:15',
      units: 16,
      received: 16,
      guideNumber: 81,
      transporter: {
        name: 'Luis Ramírez',
        idNumber: '1718293045',
        plate: 'PBA-1234',
      },
    }),
    makeTransfer({
      code: 'TRF-0080',
      status: 'WITH_DIFFERENCES',
      source: GYE,
      destination: CUE,
      requestDate: '2026-12-08',
      shipDate: '2026-12-08',
      estimatedArrivalDate: '2026-12-09',
      arrivalDate: '2026-12-09',
      arrivalTime: '16:20',
      units: 10,
      received: 8,
      guideNumber: 80,
      transporter: {
        name: 'Carlos Vera',
        idNumber: '0912345678',
        plate: 'PBC-4421',
      },
    }),
    makeTransfer({
      code: 'TRF-0079',
      orderNumber: 'PED-1035',
      type: 'ORDER',
      status: 'PENDING',
      source: GYE,
      destination: UIO,
      requestDate: '2026-12-07',
      units: 5,
    }),
    makeTransfer({
      code: 'TRF-0078',
      status: 'PREPARING',
      source: UIO,
      destination: CUE,
      requestDate: '2026-12-07',
      units: 14,
    }),
    makeTransfer({
      code: 'TRF-0077',
      status: 'PENDING',
      source: CUE,
      destination: GYE,
      requestDate: '2026-12-06',
      units: 7,
    }),
    makeTransfer({
      code: 'TRF-0076',
      orderNumber: 'PED-1040',
      type: 'ORDER',
      status: 'IN_TRANSIT',
      source: GYE,
      destination: CUE,
      requestDate: '2026-12-06',
      shipDate: '2026-12-07',
      estimatedArrivalDate: '2026-12-08',
      units: 9,
      guideNumber: 76,
      transporter: {
        name: 'Luis Ramírez',
        idNumber: '1718293045',
        plate: 'PBA-1234',
      },
    }),
    ...['TRF-0075', 'TRF-0074', 'TRF-0073', 'TRF-0072', 'TRF-0071'].map(
      (code, index) =>
        makeTransfer({
          code,
          status: 'PENDING',
          source: index % 2 === 0 ? GYE : UIO,
          destination: index % 2 === 0 ? CUE : GYE,
          requestDate: '2026-12-05',
          units: 4 + index,
        })
    ),
    makeTransfer({
      code: 'TRF-0070',
      status: 'PREPARING',
      source: CUE,
      destination: UIO,
      requestDate: '2026-12-05',
      units: 11,
    }),
    makeTransfer({
      code: 'TRF-0069',
      status: 'PREPARING',
      source: GYE,
      destination: UIO,
      requestDate: '2026-12-04',
      units: 6,
    }),
    makeTransfer({
      code: 'TRF-0068',
      status: 'IN_TRANSIT',
      source: UIO,
      destination: GYE,
      requestDate: '2026-12-04',
      shipDate: '2026-12-05',
      estimatedArrivalDate: '2026-12-06',
      units: 18,
      guideNumber: 68,
      transporter: {
        name: 'Luis Ramírez',
        idNumber: '1718293045',
        plate: 'PBA-1234',
      },
    }),
    makeTransfer({
      code: 'TRF-0067',
      status: 'PENDING_RECEIPT',
      source: GYE,
      destination: UIO,
      requestDate: '2026-12-03',
      shipDate: '2026-12-04',
      estimatedArrivalDate: '2026-12-05',
      arrivalDate: '2026-12-05',
      arrivalTime: '11:10',
      units: 13,
      guideNumber: 67,
      transporter: {
        name: 'Carlos Vera',
        idNumber: '0912345678',
        plate: 'PBC-4421',
      },
    }),
  ];
}

export const useTransferStore = create<TransferStoreState>()(
  persist(
    (set) => ({
      transfers: createSeedTransfers(),
      updateTransfer: (code, patch) =>
        set((state) => ({
          transfers: state.transfers.map((transfer) =>
            transfer.code === code ? { ...transfer, ...patch } : transfer
          ),
        })),
    }),
    {
      name: 'unyx-warehouse-transfers',
      partialize: (state) => ({ transfers: state.transfers }),
    }
  )
);
