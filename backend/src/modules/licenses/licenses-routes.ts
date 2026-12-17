import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as licensesController from './licenses-controller';
import {
  createLicenseSchema,
  licenseIdParamSchema,
  listLicensesQuerySchema,
  updateLicenseSchema,
} from './dto/licenses.dto';

export const licensesRoutes = Router();

licensesRoutes.use(authenticate);

licensesRoutes.get('/current', licensesController.current);
licensesRoutes.get(
  '/',
  validate(listLicensesQuerySchema, 'query'),
  licensesController.list
);
licensesRoutes.get(
  '/:id',
  validate(licenseIdParamSchema, 'params'),
  licensesController.getById
);
licensesRoutes.post(
  '/',
  validate(createLicenseSchema),
  licensesController.create
);
licensesRoutes.patch(
  '/:id',
  validate(licenseIdParamSchema, 'params'),
  validate(updateLicenseSchema),
  licensesController.update
);
licensesRoutes.delete(
  '/:id',
  validate(licenseIdParamSchema, 'params'),
  licensesController.remove
);
