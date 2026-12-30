import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import { sendSuccess } from '../../utils/api-response';
import * as locationsService from './warehouse-locations.service';
import * as inventoryService from './warehouse-inventory.service';
import * as pickingService from './warehouse-picking.service';
import * as transfersService from './warehouse-transfers.service';
import * as countsService from './warehouse-counts.service';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

// ==================== Secciones ====================
export const listLocations = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.listLocations(actor(req));
  sendSuccess(res, data);
});

export const getLocationByQrCode = asyncHandler(async (req: Request, res: Response) => {
  const code = decodeURIComponent(String(req.params.code ?? ''));
  const data = await locationsService.getLocationByQrCode(actor(req), code);
  sendSuccess(res, data);
});

export const createLocation = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.createLocation(actor(req), req.body);
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateLocation = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.updateLocation(actor(req), String(req.params.id), req.body);
  sendSuccess(res, data);
});

export const deactivateLocation = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.deactivateLocation(
    actor(req),
    String(req.params.id),
    req.body.reason
  );
  sendSuccess(res, data);
});

export const reactivateLocation = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.reactivateLocation(
    actor(req),
    String(req.params.id),
    req.body.reason
  );
  sendSuccess(res, data);
});

// ==================== DISTRIBUCIÓN / TIPOS DE CAJAS / PAQUETES ====================
export const getWarehouseLayout = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.getWarehouseLayout(actor(req));
  sendSuccess(res, data);
});

export const saveWarehouseLayout = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.saveWarehouseLayout(actor(req), req.body);
  sendSuccess(res, data);
});

export const listBoxTypes = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.listBoxTypes(actor(req));
  sendSuccess(res, data);
});

export const createBoxType = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.createBoxType(actor(req), req.body);
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateBoxType = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.updateBoxType(
    actor(req),
    String(req.params.id),
    req.body
  );
  sendSuccess(res, data);
});

export const deleteBoxType = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.deleteBoxType(actor(req), String(req.params.id));
  sendSuccess(res, data);
});

export const addLocationPackage = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.addLocationPackage(
    actor(req),
    String(req.params.id),
    req.body
  );
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateLocationPackage = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.updateLocationPackage(
    actor(req),
    String(req.params.id),
    String(req.params.packageId),
    req.body
  );
  sendSuccess(res, data);
});

export const deleteLocationPackage = asyncHandler(async (req: Request, res: Response) => {
  const data = await locationsService.deleteLocationPackage(
    actor(req),
    String(req.params.id),
    String(req.params.packageId)
  );
  sendSuccess(res, data);
});

// ==================== INVENTARIO Y MOVIMIENTOS ====================
export const getInventoryState = asyncHandler(async (req: Request, res: Response) => {
  const data = await inventoryService.getInventoryState(actor(req));
  sendSuccess(res, data);
});

export const saveDistribution = asyncHandler(async (req: Request, res: Response) => {
  const data = await inventoryService.saveVariantDistribution(
    actor(req),
    decodeURIComponent(String(req.params.variantSku ?? '')),
    req.body
  );
  sendSuccess(res, data);
});

export const saveLocationsDistribution = asyncHandler(async (req: Request, res: Response) => {
  const data = await inventoryService.saveVariantLocationDistribution(
    actor(req),
    decodeURIComponent(String(req.params.variantSku ?? '')),
    req.body
  );
  sendSuccess(res, data);
});

export const createMovement = asyncHandler(async (req: Request, res: Response) => {
  const data = await inventoryService.registerInventoryMovement(actor(req), req.body);
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const getContificoProductStock = asyncHandler(async (req: Request, res: Response) => {
  const data = await inventoryService.getContificoStockBySku(
    actor(req),
    decodeURIComponent(String(req.params.variantSku ?? ''))
  );
  sendSuccess(res, data);
});

export const getContificoStatus = asyncHandler(async (_req: Request, res: Response) => {
  const data = await inventoryService.getContificoStatus();
  sendSuccess(res, data);
});

// ==================== PICKING ====================
export const listPicking = asyncHandler(async (req: Request, res: Response) => {
  const data = await pickingService.listPickingOrders(actor(req));
  sendSuccess(res, data);
});

export const getPickingById = asyncHandler(async (req: Request, res: Response) => {
  const data = await pickingService.getPickingOrderById(
    actor(req),
    decodeURIComponent(String(req.params.id ?? ''))
  );
  sendSuccess(res, data);
});

export const syncPicking = asyncHandler(async (req: Request, res: Response) => {
  const data = await pickingService.syncPickingOrders(actor(req), req.body.orders);
  sendSuccess(res, data);
});

export const assignPicking = asyncHandler(async (req: Request, res: Response) => {
  const data = await pickingService.assignPickingResponsible(
    actor(req),
    decodeURIComponent(String(req.params.id ?? '')),
    req.body
  );
  sendSuccess(res, data);
});

export const updatePickingItem = asyncHandler(async (req: Request, res: Response) => {
  const data = await pickingService.updatePickingItem(
    actor(req),
    decodeURIComponent(String(req.params.id ?? '')),
    decodeURIComponent(String(req.params.itemId ?? '')),
    req.body
  );
  sendSuccess(res, data);
});

// ==================== TRANSFERENCIAS ====================
export const listTransfers = asyncHandler(async (req: Request, res: Response) => {
  const data = await transfersService.listTransfers(actor(req));
  sendSuccess(res, data);
});

export const createTransfer = asyncHandler(async (req: Request, res: Response) => {
  const data = await transfersService.createTransfer(actor(req), req.body);
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateTransfer = asyncHandler(async (req: Request, res: Response) => {
  const data = await transfersService.updateTransfer(actor(req), String(req.params.code), req.body);
  sendSuccess(res, data);
});

export const registerReception = asyncHandler(async (req: Request, res: Response) => {
  const data = await transfersService.registerReception(actor(req), String(req.params.code), req.body);
  sendSuccess(res, data);
});

export const resolveIncident = asyncHandler(async (req: Request, res: Response) => {
  const data = await transfersService.resolveIncident(
    actor(req),
    String(req.params.code),
    String(req.params.incidentId),
    req.body
  );
  sendSuccess(res, data);
});

export const syncTransferToContifico = asyncHandler(async (req: Request, res: Response) => {
  const data = await transfersService.manualSyncTransferToContifico(
    actor(req),
    String(req.params.code)
  );
  sendSuccess(res, data);
});

// ==================== CONTEOS ====================
export const listCounts = asyncHandler(async (req: Request, res: Response) => {
  const data = await countsService.listCounts(actor(req));
  sendSuccess(res, data);
});

export const createCount = asyncHandler(async (req: Request, res: Response) => {
  const data = await countsService.createCount(actor(req), req.body);
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateCount = asyncHandler(async (req: Request, res: Response) => {
  const data = await countsService.updateCount(actor(req), String(req.params.code), req.body);
  sendSuccess(res, data);
});
