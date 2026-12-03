import type { PlatformAdmin, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';

interface PlatformAuditInput {
  platformAdmin: PlatformAdmin;
  action: string;
  entity: string;
  entityId?: string | null;
  targetCompanyId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string;
  userAgent?: string;
}

export async function writePlatformAudit(input: PlatformAuditInput): Promise<void> {
  await prisma.platformAuditLog.create({
    data: {
      platformAdminId: input.platformAdmin.id,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      targetCompanyId: input.targetCompanyId ?? null,
      metadata: input.metadata,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    },
  });
}
