import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as branchesController from './branches-controller';
import {
  branchIdParamSchema,
  createBranchSchema,
  listBranchesQuerySchema,
  updateBranchSchema,
} from './dto/branches.dto';

export const branchesRoutes = Router();

branchesRoutes.use(authenticate);

branchesRoutes.get(
  '/',
  validate(listBranchesQuerySchema, 'query'),
  branchesController.list
);
branchesRoutes.get(
  '/:id',
  validate(branchIdParamSchema, 'params'),
  branchesController.getById
);
branchesRoutes.post(
  '/',
  requireRole('OWNER', 'ADMIN'),
  validate(createBranchSchema),
  branchesController.create
);
branchesRoutes.patch(
  '/:id',
  requireRole('OWNER', 'ADMIN'),
  validate(branchIdParamSchema, 'params'),
  validate(updateBranchSchema),
  branchesController.update
);
branchesRoutes.delete(
  '/:id',
  requireRole('OWNER', 'ADMIN'),
  validate(branchIdParamSchema, 'params'),
  branchesController.remove
);
