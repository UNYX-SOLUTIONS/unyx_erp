import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as companiesController from './companies-controller';
import {
  addCompanyMemberSchema,
  companyIdParamSchema,
  companyMemberParamSchema,
  createBranchSchema,
  createCompanySchema,
  listCompaniesQuerySchema,
  updateCompanySchema,
} from './dto/companies.dto';

export const companiesRoutes = Router();

companiesRoutes.use(authenticate, requireRole('OWNER', 'ADMIN'));

companiesRoutes.get(
  '/',
  validate(listCompaniesQuerySchema, 'query'),
  companiesController.list
);
companiesRoutes.get(
  '/:id',
  validate(companyIdParamSchema, 'params'),
  companiesController.getById
);
companiesRoutes.post('/', validate(createCompanySchema), companiesController.create);
companiesRoutes.patch(
  '/:id',
  validate(companyIdParamSchema, 'params'),
  validate(updateCompanySchema),
  companiesController.update
);
companiesRoutes.delete(
  '/:id',
  validate(companyIdParamSchema, 'params'),
  companiesController.remove
);
companiesRoutes.get(
  '/:id/branches',
  validate(companyIdParamSchema, 'params'),
  companiesController.listBranches
);
companiesRoutes.post(
  '/:id/branches',
  validate(companyIdParamSchema, 'params'),
  validate(createBranchSchema),
  companiesController.createBranch
);
companiesRoutes.get(
  '/:id/members',
  validate(companyIdParamSchema, 'params'),
  companiesController.listMembers
);
companiesRoutes.post(
  '/:id/members',
  validate(companyIdParamSchema, 'params'),
  validate(addCompanyMemberSchema),
  companiesController.addMember
);
companiesRoutes.delete(
  '/:id/members/:userId',
  validate(companyMemberParamSchema, 'params'),
  companiesController.removeMember
);
