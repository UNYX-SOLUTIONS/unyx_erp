import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import {
  clearImpersonationCookie,
  clearRefreshCookie,
  readImpersonationToken,
  readRefreshToken,
  setImpersonationCookie,
  setRefreshCookie,
} from '../../utils/auth-cookies';
import * as authService from './auth-service';
import type { AuthServiceResult } from './auth-types';
import type {
  AcceptInvitationInput,
  CreateWorkspaceInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
  SwitchCompanyInput,
} from './auth-schema';

function sessionMeta(req: Request) {
  return { userAgent: req.headers['user-agent'], ipAddress: req.ip };
}

function sendAuthResult(
  res: Response,
  result: AuthServiceResult,
  statusCode: number = StatusCodes.OK
): void {
  clearImpersonationCookie(res);
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, result.response, undefined, statusCode);
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const data = await authService.register(req.body as RegisterInput, sessionMeta(req));
  sendAuthResult(res, data, StatusCodes.CREATED);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const data = await authService.login(req.body as LoginInput, sessionMeta(req));
  sendAuthResult(res, data);
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const impersonationToken = readImpersonationToken(req);
  if (impersonationToken) {
    try {
      const data = await authService.refresh(
        req.body as RefreshInput | undefined,
        sessionMeta(req),
        impersonationToken
      );
      setImpersonationCookie(res, data.refreshToken);
      sendSuccess(res, data.response);
      return;
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === StatusCodes.UNAUTHORIZED) {
        clearImpersonationCookie(res);
      } else {
        throw error;
      }
    }
  }

  const data = await authService.refresh(
    req.body as RefreshInput | undefined,
    sessionMeta(req),
    readRefreshToken(req)
  );
  sendAuthResult(res, data);
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  await Promise.all([
    authService.logout(readRefreshToken(req)),
    authService.logout(readImpersonationToken(req)),
  ]);
  clearRefreshCookie(res);
  clearImpersonationCookie(res);
  sendSuccess(res, { message: 'Sesión cerrada' });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const data = await authService.getMe(req.user);
  sendSuccess(res, data);
});

export const switchCompany = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const { companyId } = req.body as SwitchCompanyInput;
  const data = await authService.switchCompany(
    req.user,
    companyId,
    readRefreshToken(req),
    sessionMeta(req)
  );
  sendAuthResult(res, data);
});

export const invitationInfo = asyncHandler(async (req: Request, res: Response) => {
  const data = await authService.getInvitationByToken(req.params.token as string);
  sendSuccess(res, data);
});

export const acceptInvitation = asyncHandler(async (req: Request, res: Response) => {
  const data = await authService.acceptInvitation(
    req.body as AcceptInvitationInput,
    sessionMeta(req),
    req.user,
    readRefreshToken(req)
  );
  sendAuthResult(res, data, StatusCodes.CREATED);
});

export const createWorkspace = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const data = await authService.createWorkspace(
    req.user,
    req.body as CreateWorkspaceInput,
    readRefreshToken(req),
    sessionMeta(req)
  );
  sendAuthResult(res, data, StatusCodes.CREATED);
});
