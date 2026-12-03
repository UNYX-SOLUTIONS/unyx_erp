import type { PlatformAdmin } from '@prisma/client';

export {};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      platformAdmin?: PlatformAdmin;
      rawBody?: Buffer;
    }
  }
}
