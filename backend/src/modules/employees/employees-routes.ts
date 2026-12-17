import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as employeesController from './employees-controller';
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from './dto/employees.dto';

export const employeesRoutes = Router();

employeesRoutes.use(authenticate);

employeesRoutes.get(
  '/',
  validate(listEmployeesQuerySchema, 'query'),
  employeesController.list
);
employeesRoutes.get(
  '/:id',
  validate(employeeIdParamSchema, 'params'),
  employeesController.getById
);
employeesRoutes.post(
  '/',
  requireRole('OWNER', 'ADMIN'),
  validate(createEmployeeSchema),
  employeesController.create
);
employeesRoutes.patch(
  '/:id',
  requireRole('OWNER', 'ADMIN'),
  validate(employeeIdParamSchema, 'params'),
  validate(updateEmployeeSchema),
  employeesController.update
);
employeesRoutes.delete(
  '/:id',
  requireRole('OWNER', 'ADMIN'),
  validate(employeeIdParamSchema, 'params'),
  employeesController.remove
);
