import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CreateTransferInput,
  TransferIncident,
  TransferIncidentResolutionInput,
  TransferReception,
  TransferStatus,
  TransferType,
  TransferWarehouse,
  WarehouseTransfer,
} from '../types/transfer.types';
import { CUE, GYE, UIO } from '../utils/transfer-catalog';

interface TransferStoreState {
  transfers: WarehouseTransfer[];
  incidentSequence: number;
  createTransfer: (input: CreateTransferInput) => WarehouseTransfer;
  updateTransfer: (
    code: string,
    patch: Partial<WarehouseTransfer>
  ) => void;
  registerReception: (code: string, reception: TransferReception) => void;
  resolveIncident: (
    code: string,
    incidentId: string,
    resolution: TransferIncidentResolutionInput
  ) => void;
}

const CURRENT_USER = 'Xavier Naranjo';

function guide(number: number, date: string) {
  return {
    number: `001-001-${String(number).padStart(9, '0')}`,
    date,
    status: 'AUTHORIZED' as const,
  };
}

function padIncident(value: number): string {
  return `INC-${String(value).padStart(4, '0')}`;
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
  incidents = [],
  reception = null,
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
  incidents?: TransferIncident[];
  reception?: WarehouseTransfer['reception'];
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
    inboundDocuments:
      status === 'COMPLETED'
        ? [
            {
              number: `ING-${code.replace('TRF-', '')}`,
              date: arrivalDate ?? requestDate,
              status: 'RECEIVED',
              kind: 'INITIAL',
              units: received,
            },
          ]
        : [],
    reception,
    incidents,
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
      status: 'WITH_DIFFERENCES',
      source: UIO,
      destination: GYE,
      requestDate: '2026-12-09',
      shipDate: '2026-12-10',
      estimatedArrivalDate: '2026-12-11',
      arrivalDate: '2026-12-11',
      arrivalTime: '10:30',
      units: 12,
      received: 11,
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
          received: 7,
          imageUrl: null,
        },
        {
          id: 'TRF-0085-2',
          productName: 'ADRIANA BEIGE',
          sku: 'WR305-B',
          originLocation: 'A02-R01-N02',
          requested: 4,
          sent: 4,
          received: 4,
          imageUrl: null,
        },
      ],
      reception: {
        items: [
          {
            itemId: 'TRF-0085-1',
            received: 7,
            good: 5,
            damaged: 2,
            missing: 1,
            locations: [{ code: 'A01-R02-N01', quantity: 5 }],
            description:
              'Dos unidades presentan daños físicos y una unidad no llegó a la bodega de destino.',
            evidenceName: 'evidencia-fotografica.jpg',
          },
          {
            itemId: 'TRF-0085-2',
            received: 4,
            good: 4,
            damaged: 0,
            missing: 0,
            locations: [{ code: 'A02-R01-N02', quantity: 4 }],
            description: '',
            evidenceName: null,
          },
        ],
        receivedAt: '2026-12-11T10:30:00.000Z',
        notes: '',
      },
      incidents: [
        {
          id: 'INC-0029',
          type: 'DAMAGED',
          itemId: 'TRF-0085-1',
          productName: 'ADAHIA GRIS',
          sku: 'WR211-G',
          imageUrl: null,
          affected: 2,
          location: 'Zona de productos no disponibles',
          description:
            'Dos unidades presentan daños físicos y una unidad no llegó a la bodega de destino.',
          evidenceName: 'evidencia-fotografica.jpg',
          status: 'PENDING',
          createdAt: '2026-12-11T10:30:00.000Z',
          resolution: null,
        },
        {
          id: 'INC-0030',
          type: 'MISSING',
          itemId: 'TRF-0085-1',
          productName: 'ADAHIA GRIS',
          sku: 'WR211-G',
          imageUrl: null,
          affected: 1,
          location: null,
          description:
            'Dos unidades presentan daños físicos y una unidad no llegó a la bodega de destino.',
          evidenceName: null,
          status: 'PENDING',
          createdAt: '2026-12-11T10:30:00.000Z',
          resolution: null,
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
      reception: {
        items: [
          {
            itemId: 'TRF-0080-1',
            received: 8,
            good: 8,
            damaged: 0,
            missing: 2,
            locations: [{ code: 'A01-R02-N01', quantity: 8 }],
            description:
              'Dos unidades no llegaron en el despacho del transportista.',
            evidenceName: null,
          },
        ],
        receivedAt: '2026-12-09T16:20:00.000Z',
        notes: '',
      },
      incidents: [
        {
          id: 'INC-0027',
          type: 'MISSING',
          itemId: 'TRF-0080-1',
          productName: 'ADAHIA GRIS',
          sku: 'WR211-G',
          imageUrl: null,
          affected: 2,
          location: null,
          description:
            'Dos unidades no llegaron en el despacho del transportista.',
          evidenceName: null,
          status: 'PENDING',
          createdAt: '2026-12-09T16:20:00.000Z',
          resolution: null,
        },
      ],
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

function buildInboundDocuments(
  transfer: WarehouseTransfer,
  incidents: TransferIncident[]
): WarehouseTransfer['inboundDocuments'] {
  const baseNumber = `ING-${transfer.code.replace('TRF-', '')}`;
  const initialUnits = transfer.reception
    ? transfer.reception.items.reduce((sum, item) => sum + item.received, 0)
    : transfer.items.reduce((sum, item) => sum + item.received, 0);
  const initialDate = transfer.reception
    ? transfer.reception.receivedAt.slice(0, 10)
    : (transfer.arrivalDate ?? transfer.requestDate);

  const complementary = incidents
    .filter(
      (incident) =>
        incident.status === 'RESOLVED' &&
        incident.resolution?.type === 'RECEIVE_LATER'
    )
    .map((incident, index) => ({
      number: `${baseNumber}-C${index + 1}`,
      date:
        incident.resolution?.receivedAt?.slice(0, 10) ??
        incident.resolution?.resolvedAt.slice(0, 10) ??
        initialDate,
      status: 'RECEIVED' as const,
      kind: 'COMPLEMENTARY' as const,
      units: incident.resolution?.quantity ?? 0,
    }));

  return [
    {
      number: baseNumber,
      date: initialDate,
      status: 'RECEIVED',
      kind: 'INITIAL',
      units: initialUnits,
    },
    ...complementary,
  ];
}

export const useTransferStore = create<TransferStoreState>()(
  persist(
    (set, get) => ({
      transfers: createSeedTransfers(),
      incidentSequence: 31,
      createTransfer: (input) => {
        const current = get().transfers;
        const maxCode = current.reduce((max, transfer) => {
          const match = /^TRF-(\d+)$/.exec(transfer.code);
          return match ? Math.max(max, Number(match[1])) : max;
        }, 0);
        const code = `TRF-${String(maxCode + 1).padStart(4, '0')}`;
        const requestDate = input.requestDate;
        const transfer: WarehouseTransfer = {
          id: code,
          code,
          orderNumber: null,
          type: 'INTERNAL',
          status: 'PENDING',
          source: input.source,
          destination: input.destination,
          requestDate,
          shipDate: null,
          estimatedArrivalDate: input.estimatedArrivalDate,
          arrivalDate: null,
          arrivalTime: null,
          transporter: null,
          guide: null,
          inboundDocuments: [],
          reception: null,
          incidents: [],
          items: input.items.map((item, index) => ({
            id: `${code}-${index + 1}`,
            productName: item.productName,
            sku: item.sku,
            originLocation: item.originLocation,
            requested: item.requested,
            sent: 0,
            received: 0,
            imageUrl: item.imageUrl ?? null,
          })),
          notes: input.notes,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ transfers: [transfer, ...state.transfers] }));
        return transfer;
      },
      updateTransfer: (code, patch) =>
        set((state) => ({
          transfers: state.transfers.map((transfer) =>
            transfer.code === code ? { ...transfer, ...patch } : transfer
          ),
        })),
      registerReception: (code, reception) =>
        set((state) => {
          let sequence = state.incidentSequence;
          const transfers = state.transfers.map((transfer) => {
            if (transfer.code !== code) {
              return transfer;
            }

            const incidents: TransferIncident[] = [];
            for (const receivedItem of reception.items) {
              const item = transfer.items.find(
                (candidate) => candidate.id === receivedItem.itemId
              );
              if (!item) {
                continue;
              }
              if (receivedItem.damaged > 0) {
                incidents.push({
                  id: padIncident(sequence++),
                  type: 'DAMAGED',
                  itemId: item.id,
                  productName: item.productName,
                  sku: item.sku,
                  imageUrl: item.imageUrl,
                  affected: receivedItem.damaged,
                  location: 'Zona de productos no disponibles',
                  description:
                    receivedItem.description ||
                    'Unidades dañadas durante el transporte.',
                  evidenceName: receivedItem.evidenceName,
                  status: 'PENDING',
                  createdAt: reception.receivedAt,
                  resolution: null,
                });
              }
              if (receivedItem.missing > 0) {
                incidents.push({
                  id: padIncident(sequence++),
                  type: 'MISSING',
                  itemId: item.id,
                  productName: item.productName,
                  sku: item.sku,
                  imageUrl: item.imageUrl,
                  affected: receivedItem.missing,
                  location: null,
                  description:
                    receivedItem.description ||
                    'Unidades no recibidas en la bodega de destino.',
                  evidenceName: receivedItem.evidenceName,
                  status: 'PENDING',
                  createdAt: reception.receivedAt,
                  resolution: null,
                });
              }
            }

            const hasDifferences = incidents.length > 0;
            const next: WarehouseTransfer = {
              ...transfer,
              status: hasDifferences ? 'WITH_DIFFERENCES' : 'COMPLETED',
              reception,
              incidents,
              inboundDocuments: [],
              items: transfer.items.map((item) => {
                const receivedItem = reception.items.find(
                  (candidate) => candidate.itemId === item.id
                );
                return receivedItem
                  ? { ...item, received: receivedItem.received }
                  : item;
              }),
            };

            next.inboundDocuments = hasDifferences
              ? []
              : buildInboundDocuments(next, incidents);

            return next;
          });

          return { transfers, incidentSequence: sequence };
        }),
      resolveIncident: (code, incidentId, resolution) =>
        set((state) => {
          const transfers = state.transfers.map((transfer) => {
            if (transfer.code !== code) {
              return transfer;
            }
            const incident = transfer.incidents.find(
              (candidate) => candidate.id === incidentId
            );
            if (!incident || incident.status === 'RESOLVED') {
              return transfer;
            }

            const resolvedAt = new Date().toISOString();
            const incidents = transfer.incidents.map((candidate) =>
              candidate.id === incidentId
                ? {
                    ...candidate,
                    status: 'RESOLVED' as const,
                    resolution: {
                      ...resolution,
                      resolvedAt,
                      resolvedBy: CURRENT_USER,
                    },
                  }
                : candidate
            );

            const items =
              resolution.type === 'RECEIVE_LATER'
                ? transfer.items.map((item) =>
                    item.id === incident.itemId
                      ? { ...item, received: item.received + resolution.quantity }
                      : item
                  )
                : transfer.items;

            const allResolved = incidents.every(
              (candidate) => candidate.status === 'RESOLVED'
            );
            const next: WarehouseTransfer = {
              ...transfer,
              incidents,
              items,
              status: allResolved ? 'COMPLETED' : transfer.status,
            };

            next.inboundDocuments = allResolved
              ? buildInboundDocuments(next, incidents)
              : transfer.inboundDocuments;

            return next;
          });

          return { transfers };
        }),
    }),
    {
      name: 'unyx-warehouse-transfers',
      version: 3,
      migrate: () => ({
        transfers: createSeedTransfers(),
        incidentSequence: 31,
      }),
      partialize: (state) => ({
        transfers: state.transfers,
        incidentSequence: state.incidentSequence,
      }),
    }
  )
);
