// frontend/src/features/logistics/types/logistics.types.ts

export type DispatchStatus =
  | 'TO_SCHEDULE'
  | 'SCHEDULED'
  | 'TO_PICK'
  | 'HANDED_OVER'
  | 'IN_ROUTE'
  | 'DELIVERED'
  | 'INCIDENT';

export type LogisticsProfile = 'warehouse' | 'transport';

export type ControlCenterView = 'map' | 'list';

export type PanelTab = 'deliveries' | 'to-schedule';

export type RouteAssignmentMode = 'existing' | 'individual' | 'unassigned';

export type CustodyOption = 'keep' | 'return' | 'transfer';

export interface RescheduleDeliveryPayload {
  dispatchId: string;
  reason: string;
  reasonDescription: string;
  newDate: string;
  timeFrom: string;
  timeTo: string;
  teamId: string | null;
  routeMode: RouteAssignmentMode;
  routeId: string | null;
  custodyOption: CustodyOption | null;
}

export interface PrepareDeliveryPayload {
  dispatchId: string;
  date: string;
  timeFrom: string;
  timeTo: string;
  teamId: string | null;
  routeMode: RouteAssignmentMode;
  routeId: string | null;
  notes: string;
}

export interface CreateRoutePayload {
  name: string;
  date: string;
  warehouseCode: string;
  teamId: string;
  startTime: string;
}

export type ListStatusFilter = 'ALL' | DispatchStatus;

export interface DispatchProduct {
  id: string;
  name: string;
  sku: string;
  quantity: number;
}

export interface DispatchDocument {
  id: string;
  label: string;
}

export interface DispatchActivity {
  id: string;
  title: string;
  description: string;
  at: string;
  tone: 'neutral' | 'info' | 'success' | 'warning';
}

export interface DispatchDeliveryEvidencePhoto {
  id: string;
  label: string;
  time: string;
  dataUrl?: string | null;
}

export interface DispatchDeliveryEvidence {
  photoCount: number;
  signer: string;
  signedAt: string;
  photos?: DispatchDeliveryEvidencePhoto[];
  signatureDataUrl?: string | null;
}

export interface DispatchDeliveryConfirmation {
  deliveredAt: string;
  deliveredUnits: number;
  receivedBy: string;
  deliveredBy: string;
  evidence: DispatchDeliveryEvidence;
  observations?: string | null;
}

export interface DispatchPickupReception {
  confirmedAt: string;
  confirmedBy: string;
  notes: string | null;
  photos: DispatchDeliveryEvidencePhoto[];
}

export interface DeliveryConfirmationPayload {
  quantities: Array<{ productId: string; delivered: number }>;
  evidencePhotos: DispatchDeliveryEvidencePhoto[];
  recipient: { isClient: boolean; name: string };
  observations: string;
  differenceReason: string | null;
  differenceEvidenceName: string | null;
  signatureDataUrl: string | null;
}

export interface DispatchIncidentEvidence {
  id: string;
  label: string;
  time: string;
}

export interface DispatchIncidentInfo {
  type: string;
  date: string;
  time: string;
  reportedBy: string;
  observation: string;
  deliveredUnits: number;
  affectedUnits: number;
  custodyUnits: number;
  resolutionStatus: 'PENDING' | 'IN_REVIEW' | 'RESOLVED';
  evidence: DispatchIncidentEvidence[];
}

export interface IncidentReportPayload {
  motive: string;
  description: string;
  affectsWholeDispatch: boolean;
  affectedProducts: Array<{ productId: string; quantity: number }>;
  photos: DispatchDeliveryEvidencePhoto[];
}

export interface MapPoint {
  x: number;
  y: number;
}

export type LngLat = [number, number];

export interface Dispatch {
  id: string;
  code: string;
  orderNumber: string;
  orderCode: string;
  clientName: string;
  phone: string;
  zone: string;
  deliveryCity: string;
  addressLine: string;
  addressReference: string;
  date: string;
  warehouseCode: string;
  warehouseCity: string;
  timeWindow: string | null;
  estimatedArrival: string | null;
  delayMinutes: number | null;
  units: number;
  status: DispatchStatus;
  teamId: string | null;
  teamName: string | null;
  vehicleName: string | null;
  routeId: string | null;
  products: DispatchProduct[];
  documents: DispatchDocument[];
  activity: DispatchActivity[];
  mapPosition: MapPoint;
  coordinates: LngLat;
  mapLabel?: string;
  routeStop?: number;
  deliveryConfirmation?: DispatchDeliveryConfirmation | null;
  pickupReception?: DispatchPickupReception | null;
  incidentInfo?: DispatchIncidentInfo | null;
}

export interface LogisticsRoute {
  id: string;
  code: string;
  name: string;
  status: 'IN_ROUTE' | 'COMPLETED' | 'PENDING';
  driverName: string;
  vehicleName: string;
  teamId: string;
  startTime: string;
  completedStops: number;
  totalStops: number;
  nextClient: string;
  nextZone: string;
  estimatedArrival: string | null;
  estimatedDelayMinutes: number | null;
  locationUpdatedAgo: string | null;
  locationOutdatedAgo: string | null;
  date: string;
  warehouseCode: string;
  mapPath: string;
  labelPosition: MapPoint;
  pathCoordinates: LngLat[];
  labelCoordinates: LngLat;
}

export interface ControlCenterKpiCounts {
  toSchedule: number;
  scheduled: number;
  toPick: number;
  inRoute: number;
  delayed: number;
  delivered: number;
  incident: number;
}

export interface LogisticsWarehouseOption {
  code: string;
  city: string;
}
