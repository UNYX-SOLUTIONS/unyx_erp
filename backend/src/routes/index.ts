import { Router } from 'express';
import { sendSuccess } from '../utils/api-response';
import { authRoutes } from '../modules/auth/auth-routes';
import { branchesRoutes } from '../modules/branches/branches-routes';
import { companiesRoutes } from '../modules/companies/companies-routes';
import { employeesRoutes } from '../modules/employees/employees-routes';
import { licensesRoutes } from '../modules/licenses/licenses-routes';
import { rolesRoutes } from '../modules/roles/roles-routes';
import { usersRoutes } from '../modules/users/users-routes';
import { productsRoutes } from '../modules/products/products-routes';
import { ordersRoutes } from '../modules/orders/orders-routes';
import { warehousesRoutes } from '../modules/warehouses/warehouses-routes';
import { altosaRoutes } from '../integrations/altosa/altosa-routes';
import { contificoProxyRoutes } from '../integrations/altosa/altosa-contifico-proxy';
import { kommoRoutes } from '../integrations/kommo/kommo-routes';
import { metaFeedAdminRoutes } from '../modules/meta-feed/meta-feed-routes';

export const router = Router();

router.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/companies', companiesRoutes);
router.use('/branches', branchesRoutes);
router.use('/employees', employeesRoutes);
router.use('/licenses', licensesRoutes);
router.use('/roles', rolesRoutes);
router.use('/users', usersRoutes);
router.use('/products', productsRoutes);
router.use('/orders', ordersRoutes);
router.use('/warehouses', warehousesRoutes);
router.use('/integrations/altosa', altosaRoutes);
router.use('/integrations/contifico', contificoProxyRoutes);
router.use('/integrations/kommo', kommoRoutes);
router.use('/integrations/meta', metaFeedAdminRoutes);
