import type { OrderStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { logger } from '../../config/logger';
import { notifyKommoLeadStatus } from '../../integrations/altosa/altosa-orchestrator';

export interface KommoSyncResult {
  synced: boolean;
  error?: string;
}

interface SyncOrderStatusInput {
  orderId: string;
  companyId: string;
  leadId: string;
  orderNumber: string;
  status: OrderStatus;
  comment?: string;
}

/**
 * Write-through best-effort hacia Kommo. Nunca lanza: un fallo de Kommo no
 * revierte el cambio de estado ni el historial ya confirmados en el ERP.
 */
export async function syncOrderStatusToKommo(
  input: SyncOrderStatusInput
): Promise<KommoSyncResult> {
  if (!/^\d+$/.test(input.leadId.trim())) {
    return { synced: false };
  }

  try {
    const { data } = await notifyKommoLeadStatus(
      input.leadId,
      {
        status: input.status,
        orderNumber: input.orderNumber,
        ...(input.comment ? { comment: input.comment } : {}),
      },
      input.companyId
    );

    if (!data.noted) {
      return { synced: false };
    }

    await prisma.order.updateMany({
      where: { id: input.orderId, companyId: input.companyId },
      data: { kommoSyncedAt: new Date() },
    });

    return { synced: true };
  } catch (error) {
    logger.warn(
      {
        err: error,
        orderId: input.orderId,
        leadId: input.leadId,
        status: input.status,
      },
      'No se pudo sincronizar el estado del pedido con Kommo (best-effort)'
    );

    return {
      synced: false,
      error: error instanceof Error ? error.message : 'Error desconocido',
    };
  }
}
