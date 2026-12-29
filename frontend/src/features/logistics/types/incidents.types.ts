import type { CustodyOption, RouteAssignmentMode } from './logistics.types';

export type IncidentStatus = 'PENDING' | 'IN_PROGRESS' | 'TO_EXECUTE' | 'RESOLVED';

export type IncidentStatusFilter = 'ALL' | IncidentStatus;

export type IncidentActionType =
  | 'CONTINUE_DELIVERY'
  | 'RESCHEDULE'
  | 'RETURN_TO_WAREHOUSE'
  | 'REPLACEMENT';

export type IncidentActionStatus = 'PENDING' | 'EXECUTED';

export type ReplacementStage = 'PREPARACION' | 'DESPACHO';

export interface IncidentProductQuantity {
  productId: string;
  quantity: number;
}

export interface IncidentProduct {
  id: string;
  name: string;
  sku: string;
  quantity: number;
  underCustody: number;
  unaffected: number;
  affected: number;
  affectedNote: string | null;
}

export interface IncidentEvidence {
  id: string;
  label: string;
  time: string;
}

export interface IncidentActivity {
  id: string;
  title: string;
  description: string;
  at: string;
  tone: 'neutral' | 'info' | 'success' | 'warning';
}

export interface IncidentAction {
  id: string;
  type: IncidentActionType;
  status: IncidentActionStatus;
  quantities: IncidentProductQuantity[];
  observations: string;
  executedAt?: string | null;
  executedBy?: string | null;
  instructions?: string;
  totalDelivered?: number;
  evidenceRegistered?: boolean;
  signatureRegistered?: boolean;
  newDate?: string;
  timeFrom?: string;
  timeTo?: string;
  teamId?: string;
  teamName?: string;
  vehicleName?: string;
  routeMode?: RouteAssignmentMode;
  routeCode?: string | null;
  routeName?: string | null;
  custodyOption?: CustodyOption | null;
  orderCode?: string;
  destinationWarehouseCode?: string;
  expectedDate?: string;
  expectedTimeFrom?: string;
  expectedTimeTo?: string;
  transportResponsible?: string;
  reason?: string;
  receivedAt?: string | null;
  receivedCondition?: string | null;
  inventoryStatus?: string | null;
  warehouseCode?: string;
  deliveredAt?: string | null;
  replacementStage?: ReplacementStage;
}

export interface IncidentResolution {
  responsible: string | null;
  definedAction: string | null;
  observations: string;
  actions: IncidentAction[];
  resolvedAt: string | null;
  resolvedTime: string | null;
  resolvedBy: string | null;
  resolutionObservations: string | null;
}

export interface IncidentCustody {
  responsible: string;
  vehicle: string;
  route: string;
  originWarehouse: string;
  currentCustody: string;
}

export interface IncidentClient {
  name: string;
  phone: string;
  zone: string;
  city: string;
  addressLine: string;
  addressReference: string;
}

export interface IncidentWarehouse {
  code: string;
  city: string;
}

export interface IncidentTeam {
  id: string;
  driverName: string;
  vehicleName: string;
}

export interface IncidentRouteRef {
  code: string;
  name: string;
}

export interface Incident {
  id: string;
  code: string;
  dispatchCode: string;
  orderCode: string;
  preparationCode: string;
  motive: string;
  origin: string;
  description: string;
  reportedBy: string;
  date: string;
  time: string;
  status: IncidentStatus;
  warehouse: IncidentWarehouse;
  team: IncidentTeam;
  route: IncidentRouteRef | null;
  client: IncidentClient;
  products: IncidentProduct[];
  evidence: IncidentEvidence[];
  activity: IncidentActivity[];
  custody: IncidentCustody;
  resolution: IncidentResolution;
}

export interface IncidentKpiCounts {
  pending: number;
  inProgress: number;
  toExecute: number;
  resolved: number;
  underCustody: number;
}

export interface IncidentRequirement {
  id: string;
  label: string;
  completed: boolean;
}
