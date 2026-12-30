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
  boxTypeIdParamSchema,
  codeOrIdParamSchema,
  createBoxTypeSchema,
  createCountSchema,
  createLocationPackageSchema,
  createLocationSchema,
  createMovementSchema,
  createTransferSchema,
  incidentParamsSchema,
  locationPackageParamsSchema,
  pickingIdParamSchema,
  pickingItemParamsSchema,
  registerReceptionSchema,
  resolveIncidentSchema,
  saveDistributionSchema,
  saveLocationDistributionSchema,
  saveWarehouseLayoutSchema,
  syncPickingOrdersSchema,
  toggleLocationReasonSchema,
  updateBoxTypeSchema,
  updateCountSchema,
  updateLocationPackageSchema,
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

// ==================== Secciones DE BODEGA ====================
warehousesRoutes.get(
  '/locations',
  requirePermission('warehouses.read'),
  opsController.listLocations
);
warehousesRoutes.get(
  '/locations/layout',
  requirePermission('warehouses.read'),
  opsController.getWarehouseLayout
);
warehousesRoutes.put(
  '/locations/layout',
  requirePermission('warehouses.update'),
  validate(saveWarehouseLayoutSchema),
  opsController.saveWarehouseLayout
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
warehousesRoutes.post(
  '/locations/:id/packages',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(createLocationPackageSchema),
  opsController.addLocationPackage
);
warehousesRoutes.patch(
  '/locations/:id/packages/:packageId',
  requirePermission('warehouses.update'),
  validate(locationPackageParamsSchema, 'params'),
  validate(updateLocationPackageSchema),
  opsController.updateLocationPackage
);
warehousesRoutes.delete(
  '/locations/:id/packages/:packageId',
  requirePermission('warehouses.update'),
  validate(locationPackageParamsSchema, 'params'),
  opsController.deleteLocationPackage
);

// ==================== TIPOS DE CAJAS ====================
warehousesRoutes.get(
  '/box-types',
  requirePermission('warehouses.read'),
  opsController.listBoxTypes
);
warehousesRoutes.post(
  '/box-types',
  requirePermission('warehouses.update'),
  validate(createBoxTypeSchema),
  opsController.createBoxType
);
warehousesRoutes.patch(
  '/box-types/:id',
  requirePermission('warehouses.update'),
  validate(boxTypeIdParamSchema, 'params'),
  validate(updateBoxTypeSchema),
  opsController.updateBoxType
);
warehousesRoutes.delete(
  '/box-types/:id',
  requirePermission('warehouses.update'),
  validate(boxTypeIdParamSchema, 'params'),
  opsController.deleteBoxType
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
