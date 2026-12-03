import type { NextFunction, Request, Response } from 'express';
import type { PlatformAdminLevel } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../config/database';
import { ApiError } from '../utils/api-error';
import { asyncHandler } from '../utils/async-handler';

export function requirePlatformAdmin(...levels: PlatformAdminLevel[]) {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
    }
    if (req.user.impersonatedById) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        'La consola de plataforma no está disponible durante una impersonación',
        'PLATFORM_FORBIDDEN'
      );
    }

    const platformAdmin = await prisma.platformAdmin.findUnique({
      where: { userId: req.user.id },
    });
    if (!platformAdmin?.isActive) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        'No tienes acceso a la consola de plataforma',
        'PLATFORM_FORBIDDEN'
      );
    }
    if (levels.length > 0 && !levels.includes(platformAdmin.level)) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        'Tu rol de plataforma no permite esta acción',
        'PLATFORM_LEVEL_FORBIDDEN'
      );
    }

    req.platformAdmin = platformAdmin;
    next();
  });
}
