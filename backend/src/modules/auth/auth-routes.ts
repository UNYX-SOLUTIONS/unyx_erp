import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth-middleware';
import { validate } from '../../middlewares/validate-middleware';
import { authRateLimiter } from '../../middlewares/rate-limit-middleware';
import {
  createWorkspaceSchema,
  loginSchema,
  registerSchema,
  switchCompanySchema,
} from './dto/auth.dto';
import * as authController from './auth-controller';

export const authRoutes = Router();

authRoutes.post('/register', authRateLimiter(), validate(registerSchema), authController.register);
authRoutes.post('/login', authRateLimiter(), validate(loginSchema), authController.login);
authRoutes.post('/refresh', authController.refresh);
authRoutes.post('/logout', authController.logout);
authRoutes.get('/me', authenticate, authController.me);
authRoutes.post(
  '/switch-company',
  authenticate,
  validate(switchCompanySchema),
  authController.switchCompany
);
authRoutes.post(
  '/workspaces',
  authenticate,
  validate(createWorkspaceSchema),
  authController.createWorkspace
);
