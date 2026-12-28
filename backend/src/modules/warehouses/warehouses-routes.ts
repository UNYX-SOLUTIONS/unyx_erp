import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as warehousesController from './warehouses-controller';
import * as opsController from './warehouse-ops-controller';
import {
  createWarehouseSchema,
  listWarehousesQuerySchema,
  updateWarehouseSchema,
  updateWarehouseStatusSchema,
  warehouseIdParamSchema,
} from './dto/warehouses.dto';
import {
  assignPickingSchema,
  codeOrIdParamSchema,
  createCountSchema,
  createLocationSchema,
  createMovementSchema,
  createTransferSchema,
  incidentParamsSchema,
  pickingIdParamSchema,
  pickingItemParamsSchema,
  registerReceptionSchema,
  resolveIncidentSchema,
  saveDistributionSchema,
  saveLocationDistributionSchema,
  syncPickingOrdersSchema,
  toggleLocationReasonSchema,
  updateCountSchema,
  updateLocationSchema,
  updatePickingItemSchema,
  updateTransferSchema,
  variantSkuParamSchema,
} from './dto/warehouse-ops.dto';

export const warehousesRoutes = Router();

warehousesRoutes.use(authenticate);

warehousesRoutes.get(
  '/options',
  requirePermission('warehouses.read'),
  warehousesController.options
);

warehousesRoutes.post(
  '/sync-contifico',
  requirePermission('warehouses.create'),
  warehousesController.syncContifico
);

warehousesRoutes.get(
  '/contifico/status',
  requirePermission('warehouses.read'),
  opsController.getContificoStatus
);

warehousesRoutes.get(
  '/contifico/product-stock/:variantSku',
  requirePermission('warehouses.read'),
  validate(variantSkuParamSchema, 'params'),
  opsController.getContificoProductStock
);

// ==================== UBICACIONES DE BODEGA ====================
warehousesRoutes.get(
  '/locations',
  requirePermission('warehouses.read'),
  opsController.listLocations
);
warehousesRoutes.get(
  '/locations/scan/:code',
  requirePermission('warehouses.read'),
  validate(codeOrIdParamSchema, 'params'),
  opsController.getLocationByQrCode
);
warehousesRoutes.post(
  '/locations',
  requirePermission('warehouses.create'),
  validate(createLocationSchema),
  opsController.createLocation
);
warehousesRoutes.patch(
  '/locations/:id',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(updateLocationSchema),
  opsController.updateLocation
);
warehousesRoutes.post(
  '/locations/:id/deactivate',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(toggleLocationReasonSchema),
  opsController.deactivateLocation
);
warehousesRoutes.post(
  '/locations/:id/reactivate',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(toggleLocationReasonSchema),
  opsController.reactivateLocation
);

// ==================== INVENTARIO Y MOVIMIENTOS ====================
warehousesRoutes.get(
  '/inventory/state',
  requirePermission('warehouses.read'),
  opsController.getInventoryState
);
warehousesRoutes.put(
  '/inventory/distributions/:variantSku',
  requirePermission('warehouses.update'),
  validate(variantSkuParamSchema, 'params'),
  validate(saveDistributionSchema),
  opsController.saveDistribution
);
warehousesRoutes.put(
  '/inventory/distributions/:variantSku/locations',
  requirePermission('warehouses.update'),
  validate(variantSkuParamSchema, 'params'),
  validate(saveLocationDistributionSchema),
  opsController.saveLocationsDistribution
);
warehousesRoutes.post(
  '/inventory/movements',
  requirePermission('warehouses.create'),
  validate(createMovementSchema),
  opsController.createMovement
);

// ==================== PICKING / PREPARACION ====================
warehousesRoutes.get(
  '/picking',
  requirePermission('warehouses.read'),
  opsController.listPicking
);
warehousesRoutes.post(
  '/picking/sync',
  requirePermission('warehouses.create'),
  validate(syncPickingOrdersSchema),
  opsController.syncPicking
);
warehousesRoutes.get(
  '/picking/:id',
  requirePermission('warehouses.read'),
  validate(pickingIdParamSchema, 'params'),
  opsController.getPickingById
);
warehousesRoutes.patch(
  '/picking/:id/items/:itemId',
  requirePermission('warehouses.update'),
  validate(pickingItemParamsSchema, 'params'),
  validate(updatePickingItemSchema),
  opsController.updatePickingItem
);
warehousesRoutes.patch(
  '/picking/:id/assign',
  requirePermission('warehouses.update'),
  validate(pickingIdParamSchema, 'params'),
  validate(assignPickingSchema),
  opsController.assignPicking
);

// ==================== TRANSFERENCIAS ====================
warehousesRoutes.get(
  '/transfers',
  requirePermission('warehouses.read'),
  opsController.listTransfers
);
warehousesRoutes.post(
  '/transfers',
  requirePermission('warehouses.create'),
  validate(createTransferSchema),
  opsController.createTransfer
);
warehousesRoutes.patch(
  '/transfers/:code',
  requirePermission('warehouses.update'),
  validate(codeOrIdParamSchema, 'params'),
  validate(updateTransferSchema),
  opsController.updateTransfer
);
warehousesRoutes.post(
  '/transfers/:code/reception',
  requirePermission('warehouses.update'),
  validate(codeOrIdParamSchema, 'params'),
  validate(registerReceptionSchema),
  opsController.registerReception
);
warehousesRoutes.post(
  '/transfers/:code/incidents/:incidentId/resolve',
  requirePermission('warehouses.update'),
  validate(incidentParamsSchema, 'params'),
  validate(resolveIncidentSchema),
  opsController.resolveIncident
);
warehousesRoutes.post(
  '/transfers/:code/sync-contifico',
  requirePermission('warehouses.update'),
  validate(codeOrIdParamSchema, 'params'),
  opsController.syncTransferToContifico
);

// ==================== CONTEOS ====================
warehousesRoutes.get(
  '/counts',
  requirePermission('warehouses.read'),
  opsController.listCounts
);
warehousesRoutes.post(
  '/counts',
  requirePermission('warehouses.create'),
  validate(createCountSchema),
  opsController.createCount
);
warehousesRoutes.patch(
  '/counts/:code',
  requirePermission('warehouses.update'),
  validate(codeOrIdParamSchema, 'params'),
  validate(updateCountSchema),
  opsController.updateCount
);

// ==================== BODEGAS CRUD ====================
warehousesRoutes.get(
  '/',
  requirePermission('warehouses.read'),
  validate(listWarehousesQuerySchema, 'query'),
  warehousesController.list
);

warehousesRoutes.get(
  '/:id',
  requirePermission('warehouses.read'),
  validate(warehouseIdParamSchema, 'params'),
  warehousesController.getById
);

warehousesRoutes.post(
  '/',
  requirePermission('warehouses.create'),
  validate(createWarehouseSchema),
  warehousesController.create
);

warehousesRoutes.patch(
  '/:id',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(updateWarehouseSchema),
  warehousesController.update
);

warehousesRoutes.patch(
  '/:id/status',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(updateWarehouseStatusSchema),
  warehousesController.updateStatus
);

warehousesRoutes.delete(
  '/:id',
  requirePermission('warehouses.delete'),
  validate(warehouseIdParamSchema, 'params'),
  warehousesController.remove
);
