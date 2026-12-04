import { Router } from 'express';
import { sendSuccess } from '../utils/api-response';
import { authRoutes } from '../modules/auth/auth-routes';
import { usersRoutes } from '../modules/users/users-routes';
import { invitationsRoutes } from '../modules/invitations/invitations-routes';
import { productsRoutes } from '../modules/products/products-routes';
import { ordersRoutes } from '../modules/orders/orders-routes';
import { warehousesRoutes } from '../modules/warehouses/warehouses-routes';
import { altosaRoutes } from '../integrations/altosa/altosa-routes';
import { contificoProxyRoutes } from '../integrations/altosa/altosa-contifico-proxy';
import { kommoRoutes } from '../integrations/kommo/kommo-routes';
import { metaFeedAdminRoutes } from '../modules/meta-feed/meta-feed-routes';
import { platformRoutes } from '../modules/platform/platform-routes';
import { billingRoutes } from '../modules/billing/billing-routes';
import { billingWebhookRoutes } from '../modules/billing/billing-webhook-routes';

export const router = Router();

router.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/invitations', invitationsRoutes);
router.use('/products', productsRoutes);
router.use('/orders', ordersRoutes);
router.use('/warehouses', warehousesRoutes);
router.use('/integrations/altosa', altosaRoutes);
router.use('/integrations/contifico', contificoProxyRoutes);
router.use('/integrations/kommo', kommoRoutes);
router.use('/integrations/meta', metaFeedAdminRoutes);
router.use('/platform', platformRoutes);
router.use('/billing/webhooks', billingWebhookRoutes);
router.use('/billing', billingRoutes);
