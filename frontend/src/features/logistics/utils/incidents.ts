import type {
  Incident,
  IncidentAction,
  IncidentActionType,
  IncidentProduct,
  IncidentRequirement,
  IncidentStatus,
  IncidentTeam,
  IncidentWarehouse,
} from '../types/incidents.types';
import { formatNumericDate } from './logistics-format';

export function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
}

export const INCIDENT_STATUS_META: Record<
  IncidentStatus,
  { label: string; badgeClass: string; textClass: string }
> = {
  PENDING: {
    label: 'Pendiente',
    badgeClass:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
    textClass: 'text-red-600 dark:text-red-400',
  },
  IN_PROGRESS: {
    label: 'En gestión',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
    textClass: 'text-blue-600 dark:text-blue-400',
  },
  TO_EXECUTE: {
    label: 'Por ejecutar',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  RESOLVED: {
    label: 'Resuelta',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
};

export const INCIDENT_STATUS_TABS: Array<{
  value: 'ALL' | IncidentStatus;
  label: string;
}> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PENDING', label: 'Pendientes' },
  { value: 'IN_PROGRESS', label: 'En gestión' },
  { value: 'TO_EXECUTE', label: 'Por ejecutar' },
  { value: 'RESOLVED', label: 'Resueltas' },
];

export const INCIDENT_WAREHOUSES: IncidentWarehouse[] = [
  { code: 'GYE', city: 'Guayaquil' },
  { code: 'UIO', city: 'Quito' },
  { code: 'CUE', city: 'Cuenca' },
];

export const REPLACEMENT_WAREHOUSES: Array<
  IncidentWarehouse & { stock: number }
> = [
  { code: 'GYE', city: 'Guayaquil', stock: 65 },
  { code: 'UIO', city: 'Quito', stock: 30 },
  { code: 'CUE', city: 'Cuenca', stock: 20 },
];

export const INCIDENT_TEAMS: IncidentTeam[] = [
  { id: 'team-luis', driverName: 'Luis Torres', vehicleName: 'Camión 02' },
  { id: 'team-carlos', driverName: 'Carlos Vera', vehicleName: 'Camión 01' },
  { id: 'team-pedro', driverName: 'Pedro Mora', vehicleName: 'Camión 03' },
  { id: 'team-diego', driverName: 'Diego Morales', vehicleName: 'Camión 04' },
  { id: 'team-marco', driverName: 'Marco Silva', vehicleName: 'Camión 06' },
];

export const INCIDENT_RESPONSIBLES = [
  'Xavier Naranjo',
  'María José Ponce',
  'Luis Torres',
  'Carlos Vera',
];

export const DEFAULT_INCIDENT_RESPONSIBLE = 'Xavier Naranjo';

export const INCIDENT_RETURN_REASONS = [
  'Producto dañado durante el transporte',
  'Producto incorrecto',
  'Faltante de mercadería',
  'Otro',
];

export const INCIDENT_PERIODS = [
  { value: 'month', label: 'Este mes' },
  { value: 'week', label: 'Últimos 7 días' },
  { value: 'all', label: 'Todos' },
];

export const INCIDENT_ACTION_LABEL: Record<IncidentActionType, string> = {
  CONTINUE_DELIVERY: 'Continuar entrega',
  RESCHEDULE: 'Reprogramar entrega',
  RETURN_TO_WAREHOUSE: 'Retornar a bodega',
  REPLACEMENT: 'Reposición de productos',
};

export const INCIDENT_ACTION_REQUIREMENT: Record<
  IncidentActionType,
  string
> = {
  CONTINUE_DELIVERY: 'Entrega de mercadería sin afectación',
  RESCHEDULE: 'Reprogramación de entrega confirmada',
  RETURN_TO_WAREHOUSE: 'Recepción de mercadería en bodega',
  REPLACEMENT: 'Entrega del producto de reposición',
};

export const INCIDENT_ACTION_ORDER: IncidentActionType[] = [
  'CONTINUE_DELIVERY',
  'RESCHEDULE',
  'RETURN_TO_WAREHOUSE',
  'REPLACEMENT',
];

export function unitLabel(count: number): string {
  return `${count} ${count === 1 ? 'unidad' : 'unidades'}`;
}

export function addDaysToDate(date: string, days: number): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }
  parsed.setDate(parsed.getDate() + days);
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function nextOrderCode(
  incident: Incident,
  prefix: 'OR' | 'REP'
): string {
  const parts = incident.code.split('-');
  const sequence = parts[1] ?? '0000';
  return `${prefix}-${sequence}-01`;
}

export function sumActionQuantities(action: IncidentAction): number {
  return action.quantities.reduce((sum, item) => sum + item.quantity, 0);
}

export function isDeliveryFailureMotive(motive: string): boolean {
  return (
    motive === 'Cliente no disponible' || motive === 'Dirección incorrecta'
  );
}

export function isDamagedProduct(
  incident: Incident,
  product: IncidentProduct
): boolean {
  if (product.affected <= 0) {
    return false;
  }
  return (
    incident.motive === 'Producto dañado' ||
    Boolean(product.affectedNote?.toLowerCase().includes('dañado'))
  );
}

export function getDeliverableQuantity(
  incident: Incident,
  product: IncidentProduct
): number {
  return isDeliveryFailureMotive(incident.motive)
    ? product.quantity
    : product.unaffected;
}

export function getReplaceableQuantity(
  incident: Incident,
  product: IncidentProduct
): number {
  return isDeliveryFailureMotive(incident.motive) ? 0 : product.affected;
}

export function getReprogrammableQuantity(
  incident: Incident,
  product: IncidentProduct
): number {
  return product.unaffected + (
    isDeliveryFailureMotive(incident.motive) ? product.affected : 0
  );
}

export function getDamagedTotal(incident: Incident): number {
  return incident.products.reduce(
    (sum, product) =>
      isDamagedProduct(incident, product) ? sum + product.affected : sum,
    0
  );
}

export function getReplaceableTotal(incident: Incident): number {
  return incident.products.reduce(
    (sum, product) => sum + getReplaceableQuantity(incident, product),
    0
  );
}

export function getReprogrammableTotal(incident: Incident): number {
  return incident.products.reduce(
    (sum, product) => sum + getReprogrammableQuantity(incident, product),
    0
  );
}

export function getDeliverableTotal(incident: Incident): number {
  return incident.products.reduce(
    (sum, product) => sum + getDeliverableQuantity(incident, product),
    0
  );
}

export interface IncidentTotals {
  original: number;
  underCustodyInitial: number;
  unaffected: number;
  affected: number;
  damaged: number;
  continueDelivered: number;
  replacementDelivered: number;
  returned: number;
  rescheduled: number;
  deliveredToClient: number;
  pendingDelivery: number;
  damagedUnderCustody: number;
  custodyUnderTransporter: number;
}

export function computeIncidentTotals(incident: Incident): IncidentTotals {
  const executed = (type: IncidentActionType) =>
    incident.resolution.actions
      .filter(
        (action) => action.type === type && action.status === 'EXECUTED'
      )
      .reduce((sum, action) => sum + sumActionQuantities(action), 0);

  const original = incident.products.reduce(
    (sum, product) => sum + product.quantity,
    0
  );
  const underCustodyInitial = incident.products.reduce(
    (sum, product) => sum + product.underCustody,
    0
  );
  const unaffected = incident.products.reduce(
    (sum, product) => sum + product.unaffected,
    0
  );
  const affected = incident.products.reduce(
    (sum, product) => sum + product.affected,
    0
  );
  const damaged = getDamagedTotal(incident);
  const continueDelivered = executed('CONTINUE_DELIVERY');
  const replacementDelivered = executed('REPLACEMENT');
  const returned = executed('RETURN_TO_WAREHOUSE');
  const rescheduled = executed('RESCHEDULE');
  const deliveredToClient = continueDelivered + replacementDelivered;
  const pendingDelivery = Math.max(
    0,
    original - deliveredToClient - returned - rescheduled
  );
  const replacementClearsCustody = Math.min(
    replacementDelivered,
    Math.max(0, affected - damaged)
  );
  const damagedUnderCustody = Math.max(0, damaged - returned);
  const custodyUnderTransporter = Math.max(
    0,
    underCustodyInitial -
      continueDelivered -
      replacementClearsCustody -
      returned -
      rescheduled
  );

  return {
    original,
    underCustodyInitial,
    unaffected,
    affected,
    damaged,
    continueDelivered,
    replacementDelivered,
    returned,
    rescheduled,
    deliveredToClient,
    pendingDelivery,
    damagedUnderCustody,
    custodyUnderTransporter,
  };
}

export interface IncidentProductProgress {
  productId: string;
  continueQty: number;
  replacementQty: number;
  rescheduledQty: number;
}

export function computeProductProgress(
  incident: Incident
): Record<string, IncidentProductProgress> {
  const result: Record<string, IncidentProductProgress> = {};
  for (const product of incident.products) {
    result[product.id] = {
      productId: product.id,
      continueQty: 0,
      replacementQty: 0,
      rescheduledQty: 0,
    };
  }
  for (const action of incident.resolution.actions) {
    if (action.status !== 'EXECUTED') {
      continue;
    }
    for (const item of action.quantities) {
      const entry = result[item.productId];
      if (!entry) {
        continue;
      }
      if (action.type === 'CONTINUE_DELIVERY') {
        entry.continueQty += item.quantity;
      }
      if (action.type === 'REPLACEMENT') {
        entry.replacementQty += item.quantity;
      }
      if (action.type === 'RESCHEDULE') {
        entry.rescheduledQty += item.quantity;
      }
    }
  }
  return result;
}

function projectExecutedActions(
  incident: Incident,
  actions: IncidentAction[]
): Incident {
  return {
    ...incident,
    resolution: {
      ...incident.resolution,
      actions: actions.map((action) => ({
        ...action,
        status: 'EXECUTED',
        replacementStage:
          action.type === 'REPLACEMENT'
            ? 'DESPACHO'
            : action.replacementStage,
      })),
    },
  };
}

export function isPlanProjectedResolvable(
  incident: Incident,
  actions: IncidentAction[]
): boolean {
  if (actions.length === 0) {
    return false;
  }
  const projected = projectExecutedActions(incident, actions);
  const totals = computeIncidentTotals(projected);
  return (
    totals.pendingDelivery === 0 &&
    totals.custodyUnderTransporter === 0 &&
    totals.damagedUnderCustody === 0
  );
}

function isActionRequirementCompleted(
  incident: Incident,
  action: IncidentAction,
  totals: IncidentTotals
): boolean {
  if (action.status !== 'EXECUTED') {
    return false;
  }
  if (action.type === 'CONTINUE_DELIVERY') {
    return totals.continueDelivered >= getDeliverableTotal(incident);
  }
  if (action.type === 'RESCHEDULE') {
    return totals.rescheduled >= getReprogrammableTotal(incident);
  }
  if (action.type === 'RETURN_TO_WAREHOUSE') {
    const damaged = getDamagedTotal(incident);
    return damaged === 0 || totals.returned >= damaged;
  }
  if (action.type === 'REPLACEMENT') {
    return totals.replacementDelivered >= getReplaceableTotal(incident);
  }
  return true;
}

export function getIncidentRequirements(
  incident: Incident
): IncidentRequirement[] {
  const actions = incident.resolution.actions;
  const totals = computeIncidentTotals(incident);
  const damagedTotal = getDamagedTotal(incident);
  const deliveryFailure = isDeliveryFailureMotive(incident.motive);
  const items: IncidentRequirement[] = actions.map((action) => {
    let label: string = INCIDENT_ACTION_REQUIREMENT[action.type];
    if (action.type === 'RETURN_TO_WAREHOUSE' && damagedTotal > 0) {
      label = 'Recepción de mercadería dañada en bodega';
    }
    if (action.type === 'CONTINUE_DELIVERY' && deliveryFailure) {
      label = 'Entrega de mercadería';
    }
    return {
      id: action.id,
      label,
      completed: isActionRequirementCompleted(incident, action, totals),
    };
  });
  const projected = computeIncidentTotals(
    projectExecutedActions(incident, actions)
  );
  if (projected.pendingDelivery > 0) {
    items.push({
      id: 'pending-delivery',
      label: `Unidades pendientes de entrega (${projected.pendingDelivery})`,
      completed: false,
    });
  }
  if (projected.damagedUnderCustody > 0) {
    items.push({
      id: 'damaged-custody',
      label: `Mercadería dañada sin retornar (${projected.damagedUnderCustody})`,
      completed: false,
    });
  }
  if (projected.custodyUnderTransporter > 0) {
    items.push({
      id: 'custody',
      label: `Custodia del transportista sin regularizar (${projected.custodyUnderTransporter})`,
      completed: false,
    });
  }
  return items;
}

export function isIncidentResolvable(incident: Incident): boolean {
  const actions = incident.resolution.actions;
  if (actions.length === 0) {
    return false;
  }
  const allExecuted = actions.every(
    (action) => action.status === 'EXECUTED'
  );
  const totals = computeIncidentTotals(incident);
  return (
    allExecuted &&
    totals.pendingDelivery === 0 &&
    totals.custodyUnderTransporter === 0 &&
    totals.damagedUnderCustody === 0
  );
}

export function buildResolutionObservation(incident: Incident): string {
  const totals = computeIncidentTotals(incident);
  const actions = incident.resolution.actions;
  const hasContinue = actions.some(
    (action) => action.type === 'CONTINUE_DELIVERY'
  );
  const hasReschedule = actions.some(
    (action) => action.type === 'RESCHEDULE'
  );
  const parts: string[] = [];
  if (hasContinue && totals.continueDelivered > 0) {
    parts.push(
      `Se completó la entrega de las ${totals.continueDelivered} unidades en buen estado`
    );
  } else if (hasReschedule && totals.rescheduled > 0) {
    parts.push(
      `Se reprogramó la entrega de ${unitLabel(totals.rescheduled)}`
    );
  }
  if (totals.returned > 0) {
    const damagedWord = totals.damaged > 0 ? 'dañada' : 'retornada';
    parts.push(
      totals.returned === 1
        ? `se retornó la unidad ${damagedWord} a bodega`
        : `se retornaron ${totals.returned} unidades ${
            totals.damaged > 0 ? 'dañadas' : ''
          } a bodega`.replace('  ', ' ')
    );
  }
  if (totals.replacementDelivered > 0) {
    parts.push(
      totals.replacementDelivered === 1
        ? 'se realizó la entrega de una unidad de reposición'
        : `se realizó la entrega de ${totals.replacementDelivered} unidades de reposición`
    );
  }
  if (parts.length === 0) {
    parts.push('Se completaron las acciones de resolución de la incidencia');
  }
  const sentence =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}.`
      : `${parts[0]}.`;
  const complete = totals.deliveredToClient >= totals.original;
  return `${sentence} ${
    complete
      ? 'El cliente recibió la totalidad de los productos correspondientes a su pedido original.'
      : 'El pedido quedó regularizado según las acciones aplicadas.'
  }`;
}

export function buildReturnReason(motive: string): string {
  if (motive === 'Producto dañado') {
    return 'Producto dañado durante el transporte';
  }
  if (
    motive === 'Producto incorrecto' ||
    motive === 'Faltante de mercadería'
  ) {
    return motive;
  }
  return 'Otro';
}

export function buildContinueInstructions(
  incident: Incident,
  authorizedTotal?: number
): string {
  const total = authorizedTotal ?? getDeliverableTotal(incident);
  const deliveryFailure = isDeliveryFailureMotive(incident.motive);
  const affected = incident.products.reduce(
    (sum, product) => sum + product.affected,
    0
  );
  const base = `Continuar con la entrega de las ${total} unidades en buen estado.`;
  if (deliveryFailure || affected === 0) {
    return base;
  }
  const damagedNames = incident.products
    .filter((product) => isDamagedProduct(incident, product))
    .map((product) => product.name)
    .join(', ');
  if (affected === 1 && damagedNames) {
    return `${base} No entregar la unidad ${damagedNames} dañada y mantenerla bajo custodia hasta su retorno a bodega.`;
  }
  return `${base} No entregar las unidades afectadas y mantenerlas bajo custodia hasta su retorno a bodega.`;
}

export function buildReturnObservations(incident: Incident): string {
  const affectedProducts = incident.products.filter(
    (product) => product.affected > 0
  );
  const affectedCount = affectedProducts.reduce(
    (sum, product) => sum + product.affected,
    0
  );
  const names = affectedProducts
    .map((product) => product.name)
    .join(', ');
  if (affectedCount === 0) {
    return 'Retornar la mercadería seleccionada para su inspección en bodega.';
  }
  return `Retornar ${
    affectedCount === 1
      ? `la unidad afectada (${names})`
      : `las ${affectedCount} unidades afectadas (${names})`
  } para su inspección y posterior gestión de reposición.`;
}

export function buildReplacementObservations(incident: Incident): string {
  const affectedProducts = incident.products.filter(
    (product) => getReplaceableQuantity(incident, product) > 0
  );
  const count = affectedProducts.reduce(
    (sum, product) => sum + getReplaceableQuantity(incident, product),
    0
  );
  const names = affectedProducts.map((product) => product.name).join(', ');
  const reasonText =
    incident.motive === 'Producto dañado'
      ? 'el producto dañado durante el transporte'
      : 'el producto afectado durante la entrega';
  if (count === 0) {
    return 'Preparar la reposición de los productos afectados.';
  }
  return `Preparar ${
    count === 1 ? 'una unidad' : `${count} unidades`
  } ${names} para reemplazar ${reasonText}.`;
}

export interface SuggestedIncidentAction {
  type: IncidentActionType;
  action: IncidentAction;
  recommended: boolean;
  summary: string;
}

export function describeIncidentAction(
  incident: Incident,
  action: IncidentAction
): string {
  const total = sumActionQuantities(action);
  if (action.type === 'CONTINUE_DELIVERY') {
    return isDeliveryFailureMotive(incident.motive)
      ? `Reintentar la entrega de ${unitLabel(total)}`
      : `Entregar ${unitLabel(total)} en buen estado`;
  }
  if (action.type === 'RESCHEDULE') {
    return `Reprogramar ${unitLabel(total)} para el ${formatNumericDate(
      action.newDate ?? incident.date
    )} · ${action.timeFrom ?? '10:00'}–${action.timeTo ?? '11:00'}`;
  }
  if (action.type === 'RETURN_TO_WAREHOUSE') {
    const warehouse =
      INCIDENT_WAREHOUSES.find(
        (candidate) => candidate.code === action.destinationWarehouseCode
      ) ?? incident.warehouse;
    return `Retornar ${unitLabel(total)} a bodega ${warehouse.city} — ${
      warehouse.code
    }`;
  }
  const warehouse =
    REPLACEMENT_WAREHOUSES.find(
      (candidate) => candidate.code === action.warehouseCode
    ) ?? REPLACEMENT_WAREHOUSES[0];
  return `Reponer ${unitLabel(total)} desde ${warehouse.city} — ${
    warehouse.code
  }`;
}

export function buildSuggestedActions(
  incident: Incident
): SuggestedIncidentAction[] {
  const totals = computeIncidentTotals(incident);
  const deliveryFailure = isDeliveryFailureMotive(incident.motive);
  const suggestions: SuggestedIncidentAction[] = [];

  const deliveryItems = incident.products
    .map((product) => ({
      productId: product.id,
      quantity: getDeliverableQuantity(incident, product),
    }))
    .filter((item) => item.quantity > 0);
  const deliveryTotal = deliveryItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  if (deliveryTotal > 0) {
    suggestions.push({
      type: 'CONTINUE_DELIVERY',
      recommended: !deliveryFailure,
      summary: deliveryFailure
        ? `Reintentar la entrega de ${unitLabel(deliveryTotal)}`
        : `Entregar ${unitLabel(deliveryTotal)} en buen estado`,
      action: {
        id: `${incident.code}-action-continue-suggested`,
        type: 'CONTINUE_DELIVERY',
        status: 'PENDING',
        quantities: deliveryItems,
        observations: '',
        instructions: buildContinueInstructions(incident, deliveryTotal),
        evidenceRegistered: false,
        signatureRegistered: false,
      },
    });
  }

  const reprogrammableItems = incident.products
    .map((product) => ({
      productId: product.id,
      quantity: getReprogrammableQuantity(incident, product),
    }))
    .filter((item) => item.quantity > 0);
  const reprogrammableTotal = reprogrammableItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  if (reprogrammableTotal > 0) {
    const newDate = addDaysToDate(getTodayDateString(), 1);
    suggestions.push({
      type: 'RESCHEDULE',
      recommended: deliveryFailure,
      summary: `Reprogramar ${unitLabel(
        reprogrammableTotal
      )} para el ${formatNumericDate(newDate)} · 10:00–11:00`,
      action: {
        id: `${incident.code}-action-reschedule-suggested`,
        type: 'RESCHEDULE',
        status: 'PENDING',
        quantities: reprogrammableItems,
        observations: 'Reprogramación coordinada con el cliente.',
        newDate,
        timeFrom: '10:00',
        timeTo: '11:00',
        teamId: incident.team.id,
        teamName: incident.team.driverName,
        vehicleName: incident.team.vehicleName,
        routeMode: 'individual',
        routeCode: null,
        routeName: 'Ruta individual',
        custodyOption: 'keep',
      },
    });
  }

  const returnItems = incident.products
    .map((product) => ({
      productId: product.id,
      quantity: product.affected,
    }))
    .filter((item) => item.quantity > 0);
  const returnTotal = returnItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  if (returnTotal > 0) {
    suggestions.push({
      type: 'RETURN_TO_WAREHOUSE',
      recommended: totals.damaged > 0,
      summary: `Retornar ${unitLabel(returnTotal)} a bodega ${
        incident.warehouse.city
      } — ${incident.warehouse.code}`,
      action: {
        id: `${incident.code}-action-return-suggested`,
        type: 'RETURN_TO_WAREHOUSE',
        status: 'PENDING',
        quantities: returnItems,
        observations: buildReturnObservations(incident),
        orderCode: nextOrderCode(incident, 'OR'),
        destinationWarehouseCode: incident.warehouse.code,
        expectedDate: incident.date,
        expectedTimeFrom: '16:00',
        expectedTimeTo: '17:00',
        transportResponsible: `${incident.custody.responsible} — ${incident.custody.vehicle}`,
        reason: buildReturnReason(incident.motive),
        receivedAt: null,
        receivedCondition: null,
        inventoryStatus: null,
      },
    });
  }

  const replaceableItems = incident.products
    .map((product) => ({
      productId: product.id,
      quantity: getReplaceableQuantity(incident, product),
    }))
    .filter((item) => item.quantity > 0);
  const replaceableTotal = replaceableItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  if (replaceableTotal > 0) {
    const defaultWarehouse =
      REPLACEMENT_WAREHOUSES.find(
        (warehouse) => warehouse.code === incident.warehouse.code
      ) ?? REPLACEMENT_WAREHOUSES[0];
    suggestions.push({
      type: 'REPLACEMENT',
      recommended: true,
      summary: `Reponer ${unitLabel(replaceableTotal)} desde ${
        defaultWarehouse.city
      } — ${defaultWarehouse.code}`,
      action: {
        id: `${incident.code}-action-replacement-suggested`,
        type: 'REPLACEMENT',
        status: 'PENDING',
        quantities: replaceableItems,
        observations: buildReplacementObservations(incident),
        orderCode: nextOrderCode(incident, 'REP'),
        warehouseCode: defaultWarehouse.code,
        replacementStage: 'PREPARACION',
      },
    });
  }

  return suggestions.sort(
    (a, b) =>
      INCIDENT_ACTION_ORDER.indexOf(a.type) -
      INCIDENT_ACTION_ORDER.indexOf(b.type)
  );
}

export function isIncidentInPeriod(
  date: string,
  period: string,
  referenceDate: string
): boolean {
  if (period === 'all') {
    return true;
  }
  const parsed = new Date(`${date}T12:00:00`);
  const reference = new Date(`${referenceDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime()) || Number.isNaN(reference.getTime())) {
    return true;
  }
  if (period === 'week') {
    const diff =
      (reference.getTime() - parsed.getTime()) / (24 * 60 * 60 * 1000);
    return diff >= 0 && diff <= 7;
  }
  return (
    parsed.getFullYear() === reference.getFullYear() &&
    parsed.getMonth() === reference.getMonth()
  );
}

export function actionStageLabel(action: IncidentAction): string {
  if (action.type === 'RETURN_TO_WAREHOUSE') {
    return action.status === 'EXECUTED'
      ? 'Ejecutada'
      : 'Pendiente de recepción';
  }
  if (action.type === 'REPLACEMENT') {
    if (action.status === 'EXECUTED') {
      return 'Ejecutada';
    }
    return action.replacementStage === 'DESPACHO'
      ? 'Pendiente de despacho'
      : 'Pendiente de preparación';
  }
  if (action.type === 'RESCHEDULE') {
    return action.status === 'EXECUTED'
      ? 'Ejecutada'
      : 'Pendiente de confirmación';
  }
  return action.status === 'EXECUTED'
    ? 'Ejecutada'
    : 'Pendiente de ejecución';
}
