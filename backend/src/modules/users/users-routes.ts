import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import {
  createUserSchema,
  updateUserCompanySchema,
  updateUserSchema,
  upsertUserEmployeeSchema,
  userIdParamSchema,
} from './dto/users.dto';
import * as usersController from './users-controller';

export const usersRoutes = Router();

usersRoutes.use(authenticate, requireRole('OWNER', 'ADMIN'));

usersRoutes.get('/', usersController.list);
usersRoutes.post('/', validate(createUserSchema), usersController.create);
usersRoutes.patch(
  '/:id',
  validate(userIdParamSchema, 'params'),
  validate(updateUserSchema),
  usersController.update
);
usersRoutes.patch(
  '/:id/company',
  validate(userIdParamSchema, 'params'),
  validate(updateUserCompanySchema),
  usersController.assignCompany
);
usersRoutes.put(
  '/:id/employee',
  validate(userIdParamSchema, 'params'),
  validate(upsertUserEmployeeSchema),
  usersController.upsertEmployee
);
