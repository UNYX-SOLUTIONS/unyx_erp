// frontend/src/features/warehouse/counts/utils/count-resolution.ts

import type {
  CountRecord,
  CountRecordResolution,
  CountResolutionType,
} from '../types/inventory-count.types';

export const COUNT_RESOLUTION_LABEL: Record<CountResolutionType, string> = {
  ADJUSTMENT: 'Ajuste de inventario',
  RELOCATION: 'Reubicación de unidades',
  RECOUNT: 'Solicitar reconteo',
  RECONCILE: 'Conciliar movimiento existente',
};

export function recordDifference(record: CountRecord): number | null {
  if (record.counted === null) {
    return null;
  }
  return record.counted - record.expected;
}

export function isDifferenceRecord(record: CountRecord): boolean {
  const difference = recordDifference(record);
  return difference !== null && difference !== 0;
}

export function isRecordResolved(record: CountRecord): boolean {
  if (!isDifferenceRecord(record)) {
    return true;
  }
  if (!record.resolution) {
    return false;
  }
  return record.resolution.type !== 'RECOUNT';
}

export function resolutionHasExecuted(
  resolution: CountRecordResolution | null
): boolean {
  return resolution?.status === 'EXECUTED';
}

export interface ResolutionSummary {
  total: number;
  withoutDifference: number;
  withDifference: number;
  resolvedDifferences: number;
  pendingDifferences: number;
  findings: number;
  positiveAdjustments: number;
  negativeAdjustments: number;
  positiveUnits: number;
  negativeUnits: number;
  reconciledMovements: number;
  relocations: number;
  pendingRecounts: number;
  executedAdjustments: number;
  allResolved: boolean;
}

export function summarizeResolutions(
  records: CountRecord[]
): ResolutionSummary {
  const summary: ResolutionSummary = {
    total: records.length,
    withoutDifference: 0,
    withDifference: 0,
    resolvedDifferences: 0,
    pendingDifferences: 0,
    findings: 0,
    positiveAdjustments: 0,
    negativeAdjustments: 0,
    positiveUnits: 0,
    negativeUnits: 0,
    reconciledMovements: 0,
    relocations: 0,
    pendingRecounts: 0,
    executedAdjustments: 0,
    allResolved: true,
  };

  for (const record of records) {
    const difference = recordDifference(record);
    if (record.isFinding) {
      summary.findings += 1;
    }
    if (difference === null || difference === 0) {
      summary.withoutDifference += 1;
    } else {
      summary.withDifference += 1;
      if (isRecordResolved(record)) {
        summary.resolvedDifferences += 1;
      } else {
        summary.pendingDifferences += 1;
      }
    }

    const resolution = record.resolution;
    if (!resolution) {
      continue;
    }
    if (resolution.type === 'ADJUSTMENT' && difference !== null) {
      if (difference > 0) {
        summary.positiveAdjustments += 1;
        summary.positiveUnits += difference;
      } else if (difference < 0) {
        summary.negativeAdjustments += 1;
        summary.negativeUnits += Math.abs(difference);
      }
      if (resolution.status === 'EXECUTED') {
        summary.executedAdjustments += 1;
      }
    } else if (resolution.type === 'RECONCILE') {
      summary.reconciledMovements += 1;
    } else if (resolution.type === 'RELOCATION') {
      summary.relocations += 1;
    } else if (resolution.type === 'RECOUNT') {
      summary.pendingRecounts += 1;
    }
  }

  summary.allResolved = summary.pendingDifferences === 0;
  return summary;
}

export function signedUnits(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}
