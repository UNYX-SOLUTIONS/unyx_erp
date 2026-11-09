import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import { createInvitationSchema, invitationIdParamSchema } from './invitations-schema';
import * as invitationsController from './invitations-controller';

export const invitationsRoutes = Router();

invitationsRoutes.use(authenticate, requireRole('OWNER', 'ADMIN'));

invitationsRoutes.get('/', invitationsController.list);
invitationsRoutes.post('/', validate(createInvitationSchema), invitationsController.create);
invitationsRoutes.delete(
  '/:id',
  validate(invitationIdParamSchema, 'params'),
  invitationsController.revoke
);
