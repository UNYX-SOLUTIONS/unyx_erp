// frontend/src/features/warehouse/counts/stores/count-store.ts

import { create } from 'zustand';
import { toast } from 'sonner';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import { getApiErrorMessage } from '@/lib/utils';
import type {
  CountActivityEntry,
  CountAdjustment,
  CountFindingInput,
  CountRecord,
  CountResolutionInput,
  CreateCountInput,
  InventoryCount,
} from '../types/inventory-count.types';
import { getLocationRecordTemplates } from '../utils/count-catalog';
import {
  isDifferenceRecord,
  recordDifference,
  signedUnits,
  summarizeResolutions,
} from '../utils/count-resolution';

interface CountStoreState {
  counts: InventoryCount[];
  isLoading: boolean;
  loaded: boolean;
  movementSequence: number;
  fetchCounts: (force?: boolean) => Promise<void>;
  createCount: (input: CreateCountInput) => Promise<InventoryCount>;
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
  reset: () => void;
}

function currentUserName(): string {
  const user = useAuthStore.getState().user;
  if (!user) return 'Usuario';
  return `${user.firstName} ${user.lastName}`.trim() || user.email || 'Usuario';
}

function persistCountToServer(code: string, updated: InventoryCount) {
  void warehouseOpsApi
    .updateCount(code, {
      status: updated.status,
      countedRecords: updated.countedRecords,
      differences: updated.differences,
      observations: updated.observations,
      locations: updated.locations,
      variants: updated.variants,
      adjustments: updated.adjustments,
      approval: updated.approval,
      activity: updated.activity,
    })
    .catch((error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo guardar el cambio del conteo.'));
    });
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

export const useCountStore = create<CountStoreState>()((set, get) => ({
  counts: [],
  isLoading: false,
  loaded: false,
  movementSequence: 88,
  fetchCounts: async (force = false) => {
    if (get().isLoading || (get().loaded && !force)) {
      return;
    }
    set({ isLoading: true });
    try {
      const counts = await warehouseOpsApi.listCounts();
      set({ counts, loaded: true });
    } finally {
      set({ isLoading: false });
    }
  },
  createCount: async (input) => {
    const created = await warehouseOpsApi.createCount(input);
    set((state) => ({ counts: [created, ...state.counts], loaded: true }));
    return created;
  },
  startCount: (code) => {
    set((state) => ({
      counts: state.counts.map((count) => {
        if (count.code !== code || count.status !== 'PENDING') {
          return count;
        }
        const initialized = initializeCountExecution(count);
        const now = new Date().toISOString();
        const updated: InventoryCount = {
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
        persistCountToServer(code, updated);
        return updated;
      }),
    }));
  },
  initializeCountRecords: (code) =>
    set((state) => ({
      counts: state.counts.map((count) => {
        if (count.code !== code) return count;
        const initialized = initializeCountExecution(count);
        if (initialized !== count) persistCountToServer(code, initialized);
        return initialized;
      }),
    })),
  updateCountRecord: (code, locationCode, recordId, counted) =>
    set((state) => ({
      counts: state.counts.map((count) => {
        if (count.code !== code) {
          return count;
        }
        const normalized =
          counted === null ? null : Math.max(0, Math.trunc(Number(counted)));
        const locations = count.locations.map((location) => {
          if (location.code !== locationCode) {
            return location;
          }
          const records = location.records.map((record) =>
            record.id === recordId ? { ...record, counted: normalized } : record
          );
          return {
            ...location,
            records,
            countedRecords: records.filter((record) => record.counted !== null).length,
          };
        });
        const updated: InventoryCount = {
          ...count,
          locations,
          countedRecords: locations.reduce(
            (sum, location) => sum + location.countedRecords,
            0
          ),
        };
        persistCountToServer(code, updated);
        return updated;
      }),
    })),
  completeCountRecords: (code) =>
    set((state) => ({
      counts: state.counts.map((count) => {
        if (count.code !== code || count.status !== 'IN_PROGRESS') {
          return count;
        }
        const locations = count.locations.map((location, locationIndex) => {
          const records = location.records.map((record) =>
            record.counted === null
              ? {
                  ...record,
                  counted:
                    locationIndex === 1 && record.variantId === 'var-alma-beige'
                      ? record.expected + 2
                      : record.expected,
                }
              : record
          );
          return {
            ...location,
            records,
            countedRecords: records.filter((record) => record.counted !== null).length,
          };
        });
        const updated: InventoryCount = {
          ...count,
          locations,
          countedRecords: locations.reduce(
            (sum, location) => sum + location.countedRecords,
            0
          ),
        };
        persistCountToServer(code, updated);
        return updated;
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
            countedRecords: records.filter((candidate) => candidate.counted !== null)
              .length,
          };
        });
        const updated: InventoryCount = {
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
        persistCountToServer(code, updated);
        return updated;
      }),
    })),
  finalizeCount: (code) =>
    set((state) => ({
      counts: state.counts.map((count) => {
        if (count.code !== code || count.status !== 'IN_PROGRESS') {
          return count;
        }
        const records = count.locations.flatMap((location) => location.records);
        if (records.length === 0 || records.some((record) => record.counted === null)) {
          return count;
        }
        const differences = records.filter(
          (record) => record.counted !== record.expected
        ).length;
        const now = new Date().toISOString();
        const updated: InventoryCount = {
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
        persistCountToServer(code, updated);
        return updated;
      }),
    })),
  resolveCountRecord: (code, locationCode, recordId, input) => {
    const actorName = currentUserName();
    set((state) => ({
      counts: state.counts.map((count) => {
        if (count.code !== code || count.status !== 'REVIEW') {
          return count;
        }
        const location = count.locations.find(
          (candidate) => candidate.code === locationCode
        );
        const record = location?.records.find((candidate) => candidate.id === recordId);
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
        const quantity = Math.max(1, Math.trunc(input.quantity || Math.abs(difference)));
        const resolution = {
          type: input.type,
          adjustmentType: input.type === 'ADJUSTMENT' ? adjustmentType : null,
          quantity,
          justification: input.justification.trim(),
          evidenceName: input.evidenceName,
          destinationLocation: input.destinationLocation,
          recountAssignee: input.recountAssignee,
          movementReference: input.movementReference,
          status: input.type === 'RECOUNT' ? ('PENDING' as const) : ('RESOLVED' as const),
          createdAt: now,
          createdBy: actorName,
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
            } registrado para ${record.name} (${signedUnits(difference)} unidades).`,
            actor: actorName,
            createdAt: now,
          });
        } else if (input.type === 'RECONCILE') {
          activities.push({
            id: `${code}-resolution-${Date.now()}`,
            title: `Movimiento ${input.movementReference ?? ''} conciliado`,
            description: `Diferencia de ${record.name} (${signedUnits(
              difference
            )}) conciliada con el movimiento ${input.movementReference ?? ''}.`,
            actor: actorName,
            createdAt: now,
          });
        } else if (input.type === 'RECOUNT') {
          activities.push({
            id: `${code}-resolution-${Date.now()}`,
            title: 'Reconteo solicitado',
            description: `Se solicitó un reconteo de ${record.name} en la ubicación ${locationCode}.`,
            actor: actorName,
            createdAt: now,
          });
        } else {
          activities.push({
            id: `${code}-resolution-${Date.now()}`,
            title: 'Reubicación registrada',
            description: `Se registró la reubicación de ${quantity} unidades de ${record.name} hacia la ubicación ${locationCode}.`,
            actor: actorName,
            createdAt: now,
          });
        }

        if (!before.allResolved && after.allResolved) {
          activities.push({
            id: `${code}-all-resolved-${Date.now()}`,
            title: 'Todas las diferencias resueltas',
            description: `Las ${after.withDifference} diferencias han sido resueltas y el conteo está listo para aprobación.`,
            actor: actorName,
            createdAt: now,
          });
        }

        const updated: InventoryCount = {
          ...count,
          locations,
          activity: [...count.activity, ...activities],
        };
        persistCountToServer(code, updated);
        return updated;
      }),
    }));
  },
  approveCount: (code, observations) => {
    const actorName = currentUserName();
    const state = get();
    const count = state.counts.find((candidate) => candidate.code === code);
    if (!count || count.status !== 'REVIEW' || count.approval) {
      return;
    }
    const records = count.locations.flatMap((location) => location.records);
    const summary = summarizeResolutions(records);
    if (!summary.allResolved) {
      return;
    }

    const now = new Date().toISOString();
    let sequence = state.movementSequence;
    const adjustments: CountAdjustment[] = count.locations.flatMap((location) =>
      location.records
        .filter(
          (record) =>
            isDifferenceRecord(record) && record.resolution?.type === 'ADJUSTMENT'
        )
        .map((record) => {
          const difference = recordDifference(record) ?? 0;
          const movementCode = `MOV-${String(sequence++).padStart(4, '0')}`;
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
        title: `Conteo aprobado por ${actorName}`,
        description:
          adjustments.length > 0
            ? `Se aprobó el conteo ${code} y se inició la ejecución de ${adjustments.length} ajustes de inventario.`
            : `Se aprobó el conteo ${code} sin ajustes de inventario pendientes.`,
        actor: actorName,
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

    const updated: InventoryCount = {
      ...count,
      status: completed ? 'COMPLETED' : 'REVIEW',
      approval: {
        approvedBy: actorName,
        approvedAt: now,
        observations: observations.trim(),
        completedAt: completed ? now : null,
        syncStatus: completed ? 'COMPLETED' : 'PROCESSING',
        retryCount: 0,
      },
      adjustments,
      activity: [...count.activity, ...activities],
    };
    persistCountToServer(code, updated);

    set((currentState) => ({
      movementSequence: sequence,
      counts: currentState.counts.map((candidate) =>
        candidate.code === code ? updated : candidate
      ),
    }));
  },
  retryAdjustmentSync: (code) => {
    const actorName = currentUserName();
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
        const updated: InventoryCount = {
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
              actor: actorName,
              createdAt: now,
            },
          ],
        };
        persistCountToServer(code, updated);
        return updated;
      }),
    }));
  },
  advanceAdjustmentSync: (code) => {
    const state = get();
    const count = state.counts.find((candidate) => candidate.code === code);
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
      const updated: InventoryCount = {
        ...count,
        approval: { ...count.approval, syncStatus: 'ERROR' },
        adjustments: count.adjustments.map((item) =>
          item.id === adjustment.id ? { ...item, status: 'ERROR' as const } : item
        ),
        activity: [
          ...count.activity,
          {
            id: `${code}-sync-error-${Date.now()}`,
            title: `Error de sincronización del ajuste de ${adjustment.productName}`,
            description: `No se recibió confirmación de Contifico para el movimiento ${adjustment.movementCode}. Tiempo de espera de respuesta agotado.`,
            actor: 'Sistema',
            createdAt: now,
          },
        ],
      };
      persistCountToServer(code, updated);
      set((currentState) => ({
        counts: currentState.counts.map((candidate) =>
          candidate.code === code ? updated : candidate
        ),
      }));
      return;
    }

    const adjustments = count.adjustments.map((item) =>
      item.id === adjustment.id ? { ...item, status: 'SYNCED' as const } : item
    );
    const allSynced = adjustments.every((item) => item.status === 'SYNCED');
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
      const updated: InventoryCount = {
        ...count,
        status: 'COMPLETED',
        approval: {
          ...count.approval,
          syncStatus: 'COMPLETED',
          completedAt,
        },
        adjustments,
        locations: count.locations.map((location) => ({
          ...location,
          records: location.records.map((record) =>
            record.resolution?.type === 'ADJUSTMENT' && record.resolution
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
        activity: [...count.activity, ...activities],
      };
      persistCountToServer(code, updated);
      set((currentState) => ({
        counts: currentState.counts.map((candidate) =>
          candidate.code === code ? updated : candidate
        ),
      }));
      return;
    }

    const updated: InventoryCount = {
      ...count,
      adjustments,
      activity: [...count.activity, ...activities],
    };
    persistCountToServer(code, updated);
    set((currentState) => ({
      counts: currentState.counts.map((candidate) =>
        candidate.code === code ? updated : candidate
      ),
    }));
  },
  reset: () =>
    set({
      counts: [],
      isLoading: false,
      loaded: false,
      movementSequence: 1,
    }),
}));
