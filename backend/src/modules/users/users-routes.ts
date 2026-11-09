import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import * as usersController from './users-controller';

export const usersRoutes = Router();

usersRoutes.use(authenticate, requireRole('OWNER', 'ADMIN'));

usersRoutes.get('/', usersController.list);
