import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as rolesController from './roles-controller';
import {
  assignCustomRoleSchema,
  assignRoleParamSchema,
  createCustomRoleSchema,
  listRolesQuerySchema,
  roleKeyParamSchema,
  setRolePermissionsSchema,
  updateCustomRoleSchema,
} from './dto/roles.dto';

export const rolesRoutes = Router();

rolesRoutes.use(authenticate);

rolesRoutes.get('/modules', rolesController.modules);
rolesRoutes.get(
  '/',
  validate(listRolesQuerySchema, 'query'),
  rolesController.list
);
rolesRoutes.post(
  '/',
  validate(createCustomRoleSchema),
  rolesController.create
);
rolesRoutes.patch(
  '/assign/:userId',
  validate(assignRoleParamSchema, 'params'),
  validate(assignCustomRoleSchema),
  rolesController.assignToUser
);
rolesRoutes.get(
  '/:key',
  validate(roleKeyParamSchema, 'params'),
  validate(listRolesQuerySchema, 'query'),
  rolesController.getByKey
);
rolesRoutes.patch(
  '/:key',
  validate(roleKeyParamSchema, 'params'),
  validate(updateCustomRoleSchema),
  rolesController.update
);
rolesRoutes.put(
  '/:key/permissions',
  validate(roleKeyParamSchema, 'params'),
  validate(setRolePermissionsSchema),
  rolesController.setPermissions
);
rolesRoutes.delete(
  '/:key',
  validate(roleKeyParamSchema, 'params'),
  validate(listRolesQuerySchema, 'query'),
  rolesController.remove
);
