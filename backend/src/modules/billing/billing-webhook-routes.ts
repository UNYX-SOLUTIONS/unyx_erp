import { Router } from 'express';
import { validate } from '../../middlewares/validate-middleware';
import * as webhookController from './billing-webhook-controller';
import {
  billingWebhookEventSchema,
  billingWebhookProviderSchema,
} from './billing-schema';

export const billingWebhookRoutes = Router();

billingWebhookRoutes.post(
  '/:provider',
  validate(billingWebhookProviderSchema, 'params'),
  validate(billingWebhookEventSchema),
  webhookController.handleWebhook
);
