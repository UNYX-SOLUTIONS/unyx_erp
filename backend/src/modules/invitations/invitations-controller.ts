import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { asyncHandler } from '../../utils/async-handler';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import * as invitationsService from './invitations-service';
import type { CreateInvitationInput } from './invitations-schema';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const invitations = await invitationsService.listInvitations(actor(req).companyId);
  sendSuccess(res, invitations);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await invitationsService.createInvitation(
    actor(req),
    req.body as CreateInvitationInput
  );
  sendSuccess(res, result, undefined, StatusCodes.CREATED);
});

export const revoke = asyncHandler(async (req: Request, res: Response) => {
  await invitationsService.revokeInvitation(actor(req), req.params.id as string);
  sendSuccess(res, { message: 'Invitación revocada' });
});
