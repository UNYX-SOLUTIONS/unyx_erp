// frontend/src/features/warehouse/counts/stores/count-store.ts

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CountActivityEntry,
  CountAdjustment,
  CountFindingInput,
  CountLocationScope,
  CountRecord,
  CountResolutionInput,
  CountStatus,
  CountType,
  CountVariantScope,
  CreateCountInput,
  InventoryCount,
} from '../types/inventory-count.types';
import {
  COUNT_SCOPE_ESTIMATES,
  getCountLocations,
  getCountVariants,
  getCountWarehouse,
  getCountZones,
  getLocationRecordTemplates,
} from '../utils/count-catalog';
import {
  isDifferenceRecord,
  recordDifference,
  signedUnits,
  summarizeResolutions,
} from '../utils/count-resolution';

interface CountStoreState {
  counts: InventoryCount[];
  movementSequence: number;
  createCount: (input: CreateCountInput) => InventoryCount;
  startCount: (code: string) => void;
  initializeCountRecords: (code: string) => void;
  updateCountRecord: (
    code: string,
    locationCode: string,
    recordId: string,
    counted: number | null
  ) => void;
  completeCountRecords: (code: string) => void;
  addCountFinding: (
    code: string,
    locationCode: string,
    finding: CountFindingInput
  ) => void;
  finalizeCount: (code: string) => void;
  resolveCountRecord: (
    code: string,
    locationCode: string,
    recordId: string,
    resolution: CountResolutionInput
  ) => void;
  approveCount: (code: string, observations: string) => void;
  retryAdjustmentSync: (code: string) => void;
  advanceAdjustmentSync: (code: string) => void;
}

const CURRENT_USER = 'Xavier Naranjo';

type SeedDescriptor = {
  code: string;
  warehouseCode: string;
  type: CountType;
  scheduledDate: string;
  status: CountStatus;
  estimatedRecords: number;
  countedRecords: number;
  differences: number | null;
  locationIndices?: number[];
  variantIndices?: number[];
};

function buildLocationScope(
  warehouseCode: string,
  indices: number[],
  counted: boolean
): CountLocationScope[] {
  const locations = getCountLocations(warehouseCode);
  return indices
    .map((index) => locations[index])
    .filter((location): location is NonNullable<typeof location> =>
      Boolean(location)
    )
    .map((location) => {
      const templates = getLocationRecordTemplates(
        warehouseCode,
        location.code
      );
      const records: CountRecord[] = counted
        ? templates.map((template, index) => ({
            id: `${location.code}-${template.variantId}-${index}`,
            variantId: template.variantId,
            name: template.name,
            sku: template.sku,
            expected: template.expected,
            counted: template.expected,
            isFinding: false,
            observation: null,
            evidenceName: null,
            resolution: null,
          }))
        : [];
      return {
        code: location.code,
        zone: location.zone,
        variants: counted ? records.length : location.variants,
        estimatedRecords: counted ? records.length : location.variants,
        countedRecords: counted ? records.length : 0,
        records,
      };
    });
}

function buildVariantScope(
  warehouseCode: string,
  indices: number[],
  counted: boolean
): CountVariantScope[] {
  const variants = getCountVariants(warehouseCode);
  return indices
    .map((index) => variants[index])
    .filter((variant): variant is NonNullable<typeof variant> =>
      Boolean(variant)
    )
    .map((variant) => ({
      ...variant,
      countedRecords: counted ? variant.estimatedRecords : 0,
    }));
}

function buildActivity(seed: SeedDescriptor): CountActivityEntry[] {
  const createdAt = `${seed.scheduledDate}T08:30:00.000Z`;
  const entries: CountActivityEntry[] = [
    {
      id: `${seed.code}-created`,
      title: 'Conteo creado',
      description: `${CURRENT_USER} creó el conteo ${seed.code} y lo asignó a ${
        getCountWarehouse(seed.warehouseCode).responsible
      }.`,
      actor: CURRENT_USER,
      createdAt,
    },
  ];

  if (seed.status === 'IN_PROGRESS' || seed.status === 'REVIEW' || seed.status === 'COMPLETED') {
    entries.push({
      id: `${seed.code}-started`,
      title: 'Conteo iniciado',
      description: `${getCountWarehouse(seed.warehouseCode).responsible} inició el conteo físico de la bodega ${getCountWarehouse(seed.warehouseCode).city} — ${getCountWarehouse(seed.warehouseCode).code}.`,
      actor: getCountWarehouse(seed.warehouseCode).responsible,
      createdAt: `${seed.scheduledDate}T09:15:00.000Z`,
    });
  }
  if (seed.status === 'REVIEW' || seed.status === 'COMPLETED') {
    entries.push({
      id: `${seed.code}-counted`,
      title: 'Conteo físico finalizado',
      description: 'Se completó el registro de cantidades físicas. Las diferencias quedaron listas para revisión.',
      actor: getCountWarehouse(seed.warehouseCode).responsible,
      createdAt: `${seed.scheduledDate}T16:40:00.000Z`,
    });
  }
  if (seed.status === 'REVIEW') {
    entries.push({
      id: `${seed.code}-review`,
      title: 'Diferencias en revisión',
      description: 'El conteo fue enviado a revisión para validar las diferencias detectadas.',
      actor: CURRENT_USER,
      createdAt: `${seed.scheduledDate}T17:05:00.000Z`,
    });
  }
  if (seed.status === 'COMPLETED') {
    entries.push({
      id: `${seed.code}-completed`,
      title: 'Conteo completado',
      description: 'Se revisaron y aprobaron las diferencias. Los ajustes de inventario fueron generados.',
      actor: CURRENT_USER,
      createdAt: `${seed.scheduledDate}T18:20:00.000Z`,
    });
  }

  return entries;
}

function buildCount(seed: SeedDescriptor): InventoryCount {
  const warehouse = getCountWarehouse(seed.warehouseCode);
  const zones = getCountZones(seed.warehouseCode).map((zone) => zone.name);
  const counted = seed.status === 'REVIEW' || seed.status === 'COMPLETED';

  let locations: CountLocationScope[] = [];
  let variants: CountVariantScope[] = [];
  let estimatedLocations = COUNT_SCOPE_ESTIMATES[seed.warehouseCode]?.locations ?? 0;
  let estimatedVariants = COUNT_SCOPE_ESTIMATES[seed.warehouseCode]?.variants ?? 0;
  let estimatedRecords = seed.estimatedRecords;
  let countedRecords = seed.countedRecords;

  if (seed.type === 'LOCATION') {
    locations = buildLocationScope(
      seed.warehouseCode,
      seed.locationIndices ?? [0, 1, 2],
      counted
    );
    estimatedLocations = locations.length;
    estimatedVariants = locations.reduce(
      (sum, location) => sum + location.variants,
      0
    );
    estimatedRecords = locations.reduce(
      (sum, location) => sum + location.estimatedRecords,
      0
    );
    countedRecords = locations.reduce(
      (sum, location) => sum + location.countedRecords,
      0
    );
  } else if (seed.type === 'SELECTIVE') {
    variants = buildVariantScope(
      seed.warehouseCode,
      seed.variantIndices ?? [0, 1, 2],
      counted
    );
    estimatedLocations = variants.reduce(
      (sum, variant) => sum + variant.locations,
      0
    );
    estimatedVariants = variants.length;
  }

  return {
    id: seed.code,
    code: seed.code,
    warehouse,
    type: seed.type,
    responsible: warehouse.responsible,
    scheduledDate: seed.scheduledDate,
    status: seed.status,
    observations: '',
    createdAt: `${seed.scheduledDate}T08:30:00.000Z`,
    createdBy: CURRENT_USER,
    estimatedLocations,
    estimatedVariants,
    estimatedRecords,
    countedRecords,
    differences: seed.differences,
    zones,
    locations,
    variants,
    adjustments: [],
    approval: null,
    activity: buildActivity(seed),
  };
}

function initializeCountExecution(count: InventoryCount): InventoryCount {
  if (count.type !== 'LOCATION' || count.locations.length === 0) {
    return count;
  }
  if (count.locations.some((location) => location.records.length > 0)) {
    return count;
  }

  const locations = count.locations.map((location, locationIndex) => {
    const templates = getLocationRecordTemplates(
      count.warehouse.code,
      location.code
    );
    const records: CountRecord[] = templates.map((template, recordIndex) => {
      let counted: number | null = null;
      if (locationIndex === 0) {
        counted = template.expected;
      } else if (locationIndex === 1 && recordIndex < 4) {
        if (recordIndex === 0) {
          counted = Math.max(0, template.expected - 2);
        } else if (recordIndex === 2) {
          counted = 0;
        } else {
          counted = template.expected;
        }
      }
      return {
        id: `${location.code}-${template.variantId}-${recordIndex}`,
        variantId: template.variantId,
        name: template.name,
        sku: template.sku,
        expected: template.expected,
        counted,
        isFinding: false,
        observation: null,
        evidenceName: null,
        resolution: null,
      };
    });
    return {
      ...location,
      records,
      variants: records.length,
      estimatedRecords: records.length,
      countedRecords: records.filter((record) => record.counted !== null)
        .length,
    };
  });

  return {
    ...count,
    locations,
    estimatedLocations: locations.length,
    estimatedVariants: locations.reduce(
      (sum, location) => sum + location.variants,
      0
    ),
    estimatedRecords: locations.reduce(
      (sum, location) => sum + location.estimatedRecords,
      0
    ),
    countedRecords: locations.reduce(
      (sum, location) => sum + location.countedRecords,
      0
    ),
  };
}

function createSeedCounts(): InventoryCount[] {
  const descriptors: SeedDescriptor[] = [
    {
      code: 'CNT-0025',
      warehouseCode: 'GYE',
      type: 'LOCATION',
      scheduledDate: '2026-12-11',
      status: 'PENDING',
      estimatedRecords: 24,
      countedRecords: 0,
      differences: null,
      locationIndices: [0, 1, 2],
    },
    {
      code: 'CNT-0024',
      warehouseCode: 'UIO',
      type: 'SELECTIVE',
      scheduledDate: '2026-12-10',
      status: 'IN_PROGRESS',
      estimatedRecords: 20,
      countedRecords: 12,
      differences: null,
      variantIndices: [0, 1, 2],
    },
    {
      code: 'CNT-0023',
      warehouseCode: 'CUE',
      type: 'GENERAL',
      scheduledDate: '2026-12-10',
      status: 'IN_PROGRESS',
      estimatedRecords: 120,
      countedRecords: 86,
      differences: null,
    },
    {
      code: 'CNT-0022',
      warehouseCode: 'GYE',
      type: 'SELECTIVE',
      scheduledDate: '2026-12-09',
      status: 'REVIEW',
      estimatedRecords: 15,
      countedRecords: 15,
      differences: 3,
      variantIndices: [0, 1, 2],
    },
    {
      code: 'CNT-0021',
      warehouseCode: 'UIO',
      type: 'LOCATION',
      scheduledDate: '2026-12-08',
      status: 'COMPLETED',
      estimatedRecords: 32,
      countedRecords: 32,
      differences: 0,
      locationIndices: [0, 1, 3, 4],
    },
    {
      code: 'CNT-0020',
      warehouseCode: 'GYE',
      type: 'GENERAL',
      scheduledDate: '2026-12-07',
      status: 'COMPLETED',
      estimatedRecords: 180,
      countedRecords: 188,
      differences: 5,
    },
  ];

  const filler: Array<{ code: string; status: CountStatus }> = [
    { code: 'CNT-0019', status: 'COMPLETED' },
    { code: 'CNT-0018', status: 'COMPLETED' },
    { code: 'CNT-0017', status: 'COMPLETED' },
    { code: 'CNT-0016', status: 'PENDING' },
    { code: 'CNT-0015', status: 'COMPLETED' },
    { code: 'CNT-0014', status: 'REVIEW' },
    { code: 'CNT-0013', status: 'COMPLETED' },
    { code: 'CNT-0012', status: 'COMPLETED' },
    { code: 'CNT-0011', status: 'COMPLETED' },
    { code: 'CNT-0010', status: 'COMPLETED' },
    { code: 'CNT-0009', status: 'PENDING' },
    { code: 'CNT-0008', status: 'COMPLETED' },
    { code: 'CNT-0007', status: 'COMPLETED' },
    { code: 'CNT-0006', status: 'COMPLETED' },
    { code: 'CNT-0005', status: 'COMPLETED' },
    { code: 'CNT-0004', status: 'COMPLETED' },
    { code: 'CNT-0003', status: 'COMPLETED' },
    { code: 'CNT-0002', status: 'COMPLETED' },
    { code: 'CNT-0001', status: 'COMPLETED' },
  ];

  const warehouses = ['GYE', 'UIO', 'CUE'];
  const types: CountType[] = ['LOCATION', 'GENERAL', 'SELECTIVE'];

  const fillerDescriptors = filler.map((entry, index) => {
    const warehouseCode = warehouses[index % warehouses.length];
    const type = types[index % types.length];
    const estimatedRecords = 48 + ((index * 7) % 80);
    const countedRecords =
      entry.status === 'PENDING'
        ? 0
        : entry.status === 'IN_PROGRESS'
          ? Math.floor(estimatedRecords / 2)
          : estimatedRecords;
    const scheduledDate = new Date(Date.UTC(2026, 11, 6 - index))
      .toISOString()
      .slice(0, 10);
    return {
      code: entry.code,
      warehouseCode,
      type,
      scheduledDate,
      status: entry.status,
      estimatedRecords,
      countedRecords,
      differences:
        entry.status === 'COMPLETED'
          ? [0, 2, 0, 1, 3, 0, 2][index % 7]
          : entry.status === 'REVIEW'
            ? 3
            : null,
      locationIndices: [0, 1],
      variantIndices: [0, 1],
    } satisfies SeedDescriptor;
  });

  return [...descriptors, ...fillerDescriptors].map(buildCount);
}

export const useCountStore = create<CountStoreState>()(
  persist(
    (set, get) => ({
      counts: createSeedCounts(),
      movementSequence: 88,
      createCount: (input) => {
        const current = get().counts;
        const maxCode = current.reduce((max, count) => {
          const match = /^CNT-(\d+)$/.exec(count.code);
          return match ? Math.max(max, Number(match[1])) : max;
        }, 0);
        const code = `CNT-${String(maxCode + 1).padStart(4, '0')}`;
        const createdAt = new Date().toISOString();
        const count: InventoryCount = {
          id: code,
          code,
          warehouse: input.warehouse,
          type: input.type,
          responsible: input.responsible,
          scheduledDate: input.scheduledDate,
          status: 'PENDING',
          observations: input.observations,
          createdAt,
          createdBy: CURRENT_USER,
          estimatedLocations: input.estimatedLocations,
          estimatedVariants: input.estimatedVariants,
          estimatedRecords: input.estimatedRecords,
          countedRecords: 0,
          differences: null,
          zones: input.zones,
          locations: input.locations,
          variants: input.variants,
          adjustments: [],
          approval: null,
          activity: [
            {
              id: `${code}-created`,
              title: 'Conteo creado',
              description: `${CURRENT_USER} creó el conteo ${code} y lo asignó a ${input.responsible}.`,
              actor: CURRENT_USER,
              createdAt,
            },
          ],
        };
        set((state) => ({ counts: [count, ...state.counts] }));
        return count;
      },
      startCount: (code) =>
        set((state) => ({
          counts: state.counts.map((count) => {
            if (count.code !== code || count.status !== 'PENDING') {
              return count;
            }
            const initialized = initializeCountExecution(count);
            const now = new Date().toISOString();
            return {
              ...initialized,
              status: 'IN_PROGRESS',
              activity: [
                ...initialized.activity,
                {
                  id: `${code}-started-${Date.now()}`,
                  title: 'Conteo iniciado',
                  description: `${count.responsible} inició el conteo físico de la bodega ${count.warehouse.city} — ${count.warehouse.code}.`,
                  actor: count.responsible,
                  createdAt: now,
                },
              ],
            };
          }),
        })),
      initializeCountRecords: (code) =>
        set((state) => ({
          counts: state.counts.map((count) =>
            count.code === code ? initializeCountExecution(count) : count
          ),
        })),
      updateCountRecord: (code, locationCode, recordId, counted) =>
        set((state) => ({
          counts: state.counts.map((count) => {
            if (count.code !== code) {
              return count;
            }
            const normalized =
              counted === null
                ? null
                : Math.max(0, Math.trunc(Number(counted)));
            const locations = count.locations.map((location) => {
              if (location.code !== locationCode) {
                return location;
              }
              const records = location.records.map((record) =>
                record.id === recordId
                  ? { ...record, counted: normalized }
                  : record
              );
              return {
                ...location,
                records,
                countedRecords: records.filter(
                  (record) => record.counted !== null
                ).length,
              };
            });
            return {
              ...count,
              locations,
              countedRecords: locations.reduce(
                (sum, location) => sum + location.countedRecords,
                0
              ),
            };
          }),
        })),
      completeCountRecords: (code) =>
        set((state) => ({
          counts: state.counts.map((count) => {
            if (count.code !== code || count.status !== 'IN_PROGRESS') {
              return count;
            }
            const locations = count.locations.map(
              (location, locationIndex) => {
                const records = location.records.map((record) =>
                  record.counted === null
                    ? {
                        ...record,
                        counted:
                          locationIndex === 1 &&
                          record.variantId === 'var-alma-beige'
                            ? record.expected + 2
                            : record.expected,
                      }
                    : record
                );
                return {
                  ...location,
                  records,
                  countedRecords: records.filter(
                    (record) => record.counted !== null
                  ).length,
                };
              }
            );
            return {
              ...count,
              locations,
              countedRecords: locations.reduce(
                (sum, location) => sum + location.countedRecords,
                0
              ),
            };
          }),
        })),
      addCountFinding: (code, locationCode, finding) =>
        set((state) => ({
          counts: state.counts.map((count) => {
            if (count.code !== code) {
              return count;
            }
            const now = new Date().toISOString();
            const quantity = Math.max(1, Math.trunc(finding.quantity));
            const locations = count.locations.map((location) => {
              if (location.code !== locationCode) {
                return location;
              }
              const record: CountRecord = {
                id: `${locationCode}-finding-${Date.now()}`,
                variantId: finding.variantId,
                name: finding.name,
                sku: finding.sku,
                expected: 0,
                counted: quantity,
                isFinding: true,
                observation: finding.observation.trim() || null,
                evidenceName: finding.evidenceName,
                resolution: null,
              };
              const records = [...location.records, record];
              return {
                ...location,
                records,
                variants: records.length,
                estimatedRecords: records.length,
                countedRecords: records.filter(
                  (candidate) => candidate.counted !== null
                ).length,
              };
            });
            return {
              ...count,
              locations,
              estimatedVariants: locations.reduce(
                (sum, location) => sum + location.variants,
                0
              ),
              estimatedRecords: locations.reduce(
                (sum, location) => sum + location.estimatedRecords,
                0
              ),
              countedRecords: locations.reduce(
                (sum, location) => sum + location.countedRecords,
                0
              ),
              activity: [
                ...count.activity,
                {
                  id: `${code}-finding-${Date.now()}`,
                  title: 'Hallazgo registrado',
                  description: `${count.responsible} registró ${quantity} ${
                    quantity === 1 ? 'unidad' : 'unidades'
                  } de ${finding.name} en la ubicación ${locationCode}.`,
                  actor: count.responsible,
                  createdAt: now,
                },
              ],
            };
          }),
        })),
      finalizeCount: (code) =>
        set((state) => ({
          counts: state.counts.map((count) => {
            if (count.code !== code || count.status !== 'IN_PROGRESS') {
              return count;
            }
            const records = count.locations.flatMap(
              (location) => location.records
            );
            if (
              records.length === 0 ||
              records.some((record) => record.counted === null)
            ) {
              return count;
            }
            const differences = records.filter(
              (record) => record.counted !== record.expected
            ).length;
            const now = new Date().toISOString();
            return {
              ...count,
              status: 'REVIEW',
              differences,
              activity: [
                ...count.activity,
                {
                  id: `${code}-finalized-${Date.now()}`,
                  title: 'Conteo físico finalizado',
                  description: `${count.responsible} completó los ${records.length} registros y envió el conteo a revisión.`,
                  actor: count.responsible,
                  createdAt: now,
                },
              ],
            };
          }),
        })),
      resolveCountRecord: (code, locationCode, recordId, input) =>
        set((state) => ({
          counts: state.counts.map((count) => {
            if (count.code !== code || count.status !== 'REVIEW') {
              return count;
            }
            const location = count.locations.find(
              (candidate) => candidate.code === locationCode
            );
            const record = location?.records.find(
              (candidate) => candidate.id === recordId
            );
            if (!location || !record) {
              return count;
            }
            const difference = recordDifference(record);
            if (difference === null || difference === 0) {
              return count;
            }

            const before = summarizeResolutions(
              count.locations.flatMap((candidate) => candidate.records)
            );
            const now = new Date().toISOString();
            const adjustmentType =
              difference > 0 ? ('POSITIVE' as const) : ('NEGATIVE' as const);
            const quantity = Math.max(
              1,
              Math.trunc(input.quantity || Math.abs(difference))
            );
            const resolution = {
              type: input.type,
              adjustmentType:
                input.type === 'ADJUSTMENT' ? adjustmentType : null,
              quantity,
              justification: input.justification.trim(),
              evidenceName: input.evidenceName,
              destinationLocation: input.destinationLocation,
              recountAssignee: input.recountAssignee,
              movementReference: input.movementReference,
              status:
                input.type === 'RECOUNT'
                  ? ('PENDING' as const)
                  : ('RESOLVED' as const),
              createdAt: now,
              createdBy: CURRENT_USER,
            };

            const locations = count.locations.map((candidate) =>
              candidate.code === locationCode
                ? {
                    ...candidate,
                    records: candidate.records.map((candidateRecord) =>
                      candidateRecord.id === recordId
                        ? { ...candidateRecord, resolution }
                        : candidateRecord
                    ),
                  }
                : candidate
            );
            const after = summarizeResolutions(
              locations.flatMap((candidate) => candidate.records)
            );

            const activities: CountActivityEntry[] = [];
            if (input.type === 'ADJUSTMENT') {
              activities.push({
                id: `${code}-resolution-${Date.now()}`,
                title: 'Resolución de ajuste registrada',
                description: `Ajuste ${
                  difference > 0 ? 'positivo' : 'negativo'
                } registrado para ${record.name} (${signedUnits(
                  difference
                )} unidades).`,
                actor: CURRENT_USER,
                createdAt: now,
              });
            } else if (input.type === 'RECONCILE') {
              activities.push({
                id: `${code}-resolution-${Date.now()}`,
                title: `Movimiento ${input.movementReference ?? ''} conciliado`,
                description: `Diferencia de ${
                  record.name
                } (${signedUnits(difference)}) conciliada con el movimiento ${
                  input.movementReference ?? ''
                }.`,
                actor: CURRENT_USER,
                createdAt: now,
              });
            } else if (input.type === 'RECOUNT') {
              activities.push({
                id: `${code}-resolution-${Date.now()}`,
                title: 'Reconteo solicitado',
                description: `Se solicitó un reconteo de ${record.name} en la ubicación ${locationCode}.`,
                actor: CURRENT_USER,
                createdAt: now,
              });
            } else {
              activities.push({
                id: `${code}-resolution-${Date.now()}`,
                title: 'Reubicación registrada',
                description: `Se registró la reubicación de ${quantity} unidades de ${record.name} hacia la ubicación ${locationCode}.`,
                actor: CURRENT_USER,
                createdAt: now,
              });
            }

            if (!before.allResolved && after.allResolved) {
              activities.push({
                id: `${code}-all-resolved-${Date.now()}`,
                title: 'Todas las diferencias resueltas',
                description: `Las ${after.withDifference} diferencias han sido resueltas y el conteo está listo para aprobación.`,
                actor: CURRENT_USER,
                createdAt: now,
              });
            }

            return {
              ...count,
              locations,
              activity: [...count.activity, ...activities],
            };
          }),
        })),
      approveCount: (code, observations) => {
        const state = get();
        const count = state.counts.find(
          (candidate) => candidate.code === code
        );
        if (!count || count.status !== 'REVIEW' || count.approval) {
          return;
        }
        const records = count.locations.flatMap(
          (location) => location.records
        );
        const summary = summarizeResolutions(records);
        if (!summary.allResolved) {
          return;
        }

        const now = new Date().toISOString();
        let sequence = state.movementSequence;
        const adjustments: CountAdjustment[] = count.locations.flatMap(
          (location) =>
            location.records
              .filter(
                (record) =>
                  isDifferenceRecord(record) &&
                  record.resolution?.type === 'ADJUSTMENT'
              )
              .map((record) => {
                const difference = recordDifference(record) ?? 0;
                const movementCode = `MOV-${String(sequence++).padStart(
                  4,
                  '0'
                )}`;
                return {
                  id: `${record.id}-adjustment`,
                  movementCode,
                  recordId: record.id,
                  locationCode: location.code,
                  productName: record.name,
                  sku: record.sku,
                  quantity: difference,
                  currentQuantity: record.expected,
                  resultingQuantity: record.counted ?? record.expected,
                  status: 'PENDING' as const,
                };
              })
        );
        const completed = adjustments.length === 0;
        const activities: CountActivityEntry[] = [
          {
            id: `${code}-approved-${Date.now()}`,
            title: `Conteo aprobado por ${CURRENT_USER}`,
            description:
              adjustments.length > 0
                ? `Se aprobó el conteo ${code} y se inició la ejecución de ${adjustments.length} ajustes de inventario.`
                : `Se aprobó el conteo ${code} sin ajustes de inventario pendientes.`,
            actor: CURRENT_USER,
            createdAt: now,
          },
        ];
        if (completed) {
          activities.push({
            id: `${code}-completed-${Date.now()}`,
            title: 'Conteo completado correctamente',
            description:
              'Todos los ajustes de inventario fueron procesados y sincronizados correctamente.',
            actor: 'Sistema',
            createdAt: now,
          });
        }

        set((currentState) => ({
          movementSequence: sequence,
          counts: currentState.counts.map((candidate) =>
            candidate.code === code
              ? {
                  ...candidate,
                  status: completed ? 'COMPLETED' : 'REVIEW',
                  approval: {
                    approvedBy: CURRENT_USER,
                    approvedAt: now,
                    observations: observations.trim(),
                    completedAt: completed ? now : null,
                    syncStatus: completed ? 'COMPLETED' : 'PROCESSING',
                    retryCount: 0,
                  },
                  adjustments,
                  activity: [...candidate.activity, ...activities],
                }
              : candidate
          ),
        }));
      },
      retryAdjustmentSync: (code) =>
        set((state) => ({
          counts: state.counts.map((count) => {
            if (
              count.code !== code ||
              !count.approval ||
              count.approval.syncStatus !== 'ERROR'
            ) {
              return count;
            }
            const now = new Date().toISOString();
            return {
              ...count,
              approval: {
                ...count.approval,
                syncStatus: 'PROCESSING',
                retryCount: count.approval.retryCount + 1,
              },
              adjustments: count.adjustments.map((adjustment) =>
                adjustment.status === 'ERROR'
                  ? { ...adjustment, status: 'PENDING' as const }
                  : adjustment
              ),
              activity: [
                ...count.activity,
                {
                  id: `${code}-retry-${Date.now()}`,
                  title: 'Reintento de sincronización ejecutado',
                  description:
                    'Se reintentó la sincronización de los ajustes pendientes con Contifico.',
                  actor: CURRENT_USER,
                  createdAt: now,
                },
              ],
            };
          }),
        })),
      advanceAdjustmentSync: (code) => {
        const state = get();
        const count = state.counts.find(
          (candidate) => candidate.code === code
        );
        if (!count?.approval || count.approval.syncStatus !== 'PROCESSING') {
          return;
        }
        const pendingIndex = count.adjustments.findIndex(
          (adjustment) => adjustment.status === 'PENDING'
        );
        if (pendingIndex === -1) {
          return;
        }
        const adjustment = count.adjustments[pendingIndex];
        const shouldFail =
          count.approval.retryCount === 0 &&
          count.adjustments.length >= 3 &&
          pendingIndex === count.adjustments.length - 1;
        const now = new Date().toISOString();

        if (shouldFail) {
          set((currentState) => ({
            counts: currentState.counts.map((candidate) =>
              candidate.code === code
                ? {
                    ...candidate,
                    approval: candidate.approval
                      ? { ...candidate.approval, syncStatus: 'ERROR' }
                      : null,
                    adjustments: candidate.adjustments.map((item) =>
                      item.id === adjustment.id
                        ? { ...item, status: 'ERROR' as const }
                        : item
                    ),
                    activity: [
                      ...candidate.activity,
                      {
                        id: `${code}-sync-error-${Date.now()}`,
                        title: `Error de sincronización del ajuste de ${adjustment.productName}`,
                        description: `No se recibió confirmación de Contifico para el movimiento ${adjustment.movementCode}. Tiempo de espera de respuesta agotado.`,
                        actor: 'Sistema',
                        createdAt: now,
                      },
                    ],
                  }
                : candidate
            ),
          }));
          return;
        }

        const adjustments = count.adjustments.map((item) =>
          item.id === adjustment.id
            ? { ...item, status: 'SYNCED' as const }
            : item
        );
        const allSynced = adjustments.every(
          (item) => item.status === 'SYNCED'
        );
        const activities: CountActivityEntry[] = [
          {
            id: `${code}-sync-${Date.now()}`,
            title:
              count.approval.retryCount > 0
                ? `Ajuste ${adjustment.movementCode} sincronizado con Contifico después del reintento`
                : `Ajuste ${adjustment.movementCode} sincronizado correctamente`,
            description: `El ajuste de ${adjustment.productName} fue sincronizado con Contifico.`,
            actor: 'Sistema',
            createdAt: now,
          },
        ];

        if (allSynced) {
          const completedAt = new Date().toISOString();
          activities.push({
            id: `${code}-completed-${Date.now()}`,
            title: 'Conteo completado correctamente',
            description:
              'Todos los ajustes de inventario fueron procesados y sincronizados correctamente.',
            actor: 'Sistema',
            createdAt: completedAt,
          });
          set((currentState) => ({
            counts: currentState.counts.map((candidate) =>
              candidate.code === code
                ? {
                    ...candidate,
                    status: 'COMPLETED',
                    approval: candidate.approval
                      ? {
                          ...candidate.approval,
                          syncStatus: 'COMPLETED',
                          completedAt,
                        }
                      : null,
                    adjustments,
                    locations: candidate.locations.map((location) => ({
                      ...location,
                      records: location.records.map((record) =>
                        record.resolution?.type === 'ADJUSTMENT' &&
                        record.resolution
                          ? {
                              ...record,
                              resolution: {
                                ...record.resolution,
                                status: 'EXECUTED' as const,
                              },
                            }
                          : record
                      ),
                    })),
                    activity: [...candidate.activity, ...activities],
                  }
                : candidate
            ),
          }));
          return;
        }

        set((currentState) => ({
          counts: currentState.counts.map((candidate) =>
            candidate.code === code
              ? {
                  ...candidate,
                  adjustments,
                  activity: [...candidate.activity, ...activities],
                }
              : candidate
          ),
        }));
      },
    }),
    {
      name: 'unyx-warehouse-counts',
      version: 3,
      migrate: (persisted) => {
        const state = persisted as
          | { counts?: InventoryCount[]; movementSequence?: number }
          | undefined;
        const counts = (state?.counts ?? []).map((count) => ({
          ...count,
          zones: count.zones ?? [],
          variants: count.variants ?? [],
          activity: count.activity ?? [],
          adjustments: count.adjustments ?? [],
          approval: count.approval ?? null,
          locations: (count.locations ?? []).map((location) => ({
            ...location,
            records: (location.records ?? []).map((record) => ({
              ...record,
              resolution: record.resolution ?? null,
            })),
          })),
        }));
        return {
          counts,
          movementSequence: state?.movementSequence ?? 88,
        };
      },
      partialize: (state) => ({
        counts: state.counts,
        movementSequence: state.movementSequence,
      }),
    }
  )
);
