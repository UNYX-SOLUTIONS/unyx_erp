export const ERP_MODULES = [
  'warehouses',
  'orders',
  'logistics',
] as const;

export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'edit',
  'update',
  'delete',
] as const;

export type ErpModule = (typeof ERP_MODULES)[number];
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const SUBMODULE_TO_ERP_MODULE: Record<string, ErpModule> = {
  warehouses: 'warehouses',
  inventory: 'warehouses',
  products: 'warehouses',
  categories: 'warehouses',
  orders: 'orders',
  customers: 'orders',
  logistics: 'logistics',
};

export const ERP_MODULE_SUBMODULES: Record<ErpModule, readonly string[]> = {
  warehouses: ['warehouses', 'inventory', 'products', 'categories'],
  orders: ['orders', 'customers'],
  logistics: ['logistics'],
};

const ERP_MODULE_SET = new Set<string>(ERP_MODULES);

export type ModulePermissionsMap = Record<string, PermissionAction[]>;

export interface CustomRoleDefinition {
  id: string;
  companyId: string;
  key: string;
  name: string;
  description: string | null;
  modules: string[];
  permissions: ModulePermissionsMap;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomRoleDetailDto extends CustomRoleDefinition {
  assignedUsersCount: number;
}

export interface CompanyRolesConfigDto {
  companyId: string;
  customRoles: CustomRoleDetailDto[];
}

const VALID_ACTIONS = new Set<string>(PERMISSION_ACTIONS);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizePermissionAction(raw: unknown): PermissionAction | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'read') {
    return 'view';
  }
  if (VALID_ACTIONS.has(normalized)) {
    return normalized as PermissionAction;
  }
  return null;
}

export function parseModulesList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const rawSet = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue;
    }
    const clean = item.trim().toLowerCase();
    if (clean) {
      rawSet.add(clean);
    }
  }

  const result = new Set<string>();
  for (const item of rawSet) {
    if (ERP_MODULE_SET.has(item)) {
      result.add(item);
    }
  }
  // Backward compatibility: legacy roles with only 'inventory' project to 'warehouses'
  if (!result.has('warehouses') && rawSet.has('inventory')) {
    result.add('warehouses');
  }

  return ERP_MODULES.filter((mod) => result.has(mod));
}

export function normalizeModulePermissions(raw: unknown): ModulePermissionsMap {
  if (!isPlainRecord(raw)) {
    return {};
  }

  const parsed: ModulePermissionsMap = {};
  for (const [moduleKey, actionsRaw] of Object.entries(raw)) {
    const cleanModule = moduleKey.trim().toLowerCase();
    if (!cleanModule || !Array.isArray(actionsRaw)) {
      continue;
    }

    const actions = new Set<PermissionAction>();
    for (const actionRaw of actionsRaw) {
      const normalized = normalizePermissionAction(actionRaw);
      if (normalized) {
        actions.add(normalized);
      }
    }

    if (actions.size > 0) {
      parsed[cleanModule] = Array.from(actions);
    }
  }

  const result: ModulePermissionsMap = {};
  for (const mod of ERP_MODULES) {
    const modActions = parsed[mod];
    if (modActions && modActions.length > 0) {
      result[mod] = modActions;
    }
  }
  // Backward compatibility: fold legacy 'inventory' into 'warehouses' only if 'warehouses' is absent
  const legacyInventoryActions = parsed.inventory;
  if (!result.warehouses && legacyInventoryActions && legacyInventoryActions.length > 0) {
    result.warehouses = legacyInventoryActions;
  }

  return result;
}

export function syncModulesWithPermissions(
  modules: readonly string[] | undefined,
  permissions: ModulePermissionsMap
): { modules: string[]; permissions: ModulePermissionsMap } {
  const normalizedPerms = normalizeModulePermissions(permissions);
  const moduleSet = new Set<string>([
    ...parseModulesList(modules ?? []),
    ...Object.keys(normalizedPerms),
  ]);
  return {
    modules: ERP_MODULES.filter((mod) => moduleSet.has(mod)),
    permissions: normalizedPerms,
  };
}

function actionListMatches(actions: readonly PermissionAction[], requiredAction: string): boolean {
  if (requiredAction === 'read' || requiredAction === 'view') {
    return actions.includes('view');
  }
  if (requiredAction === 'update' || requiredAction === 'edit') {
    return actions.includes('update') || actions.includes('edit');
  }
  if (requiredAction === 'create') {
    return actions.includes('create');
  }
  if (requiredAction === 'delete') {
    return actions.includes('delete');
  }
  return false;
}

export function matchesCustomRolePermission(
  role: Pick<CustomRoleDefinition, 'isActive' | 'modules' | 'permissions'>,
  requiredCode: string
): boolean {
  if (!role.isActive) {
    return false;
  }

  const normalizedCode = requiredCode.trim().toLowerCase();
  if (!normalizedCode) {
    return false;
  }

  if (normalizedCode === '*') {
    return (
      role.modules.includes('*') &&
      Object.keys(role.permissions).includes('*')
    );
  }

  const [moduleName, requiredAction = 'view'] = normalizedCode.split('.');
  if (!moduleName) {
    return false;
  }

  const canonicalModule = SUBMODULE_TO_ERP_MODULE[moduleName] ?? moduleName;

  if (
    role.modules.length > 0 &&
    !role.modules.includes('*') &&
    !role.modules.includes(canonicalModule) &&
    !role.modules.includes(moduleName)
  ) {
    return false;
  }

  const candidateModules = [
    role.permissions[canonicalModule],
    role.permissions[moduleName],
    role.permissions['*'],
  ];
  for (const actions of candidateModules) {
    if (!actions || actions.length === 0) {
      continue;
    }
    if (requiredAction === '*' || actionListMatches(actions, requiredAction)) {
      return true;
    }
  }

  return false;
}

export function expandRolePermissionsToCodes(permissions: ModulePermissionsMap): string[] {
  const normalized = normalizeModulePermissions(permissions);
  const codes = new Set<string>();
  for (const [moduleName, actions] of Object.entries(normalized)) {
    const targets =
      ERP_MODULE_SUBMODULES[moduleName as ErpModule] ?? [moduleName];
    const uniqueTargets = new Set<string>([moduleName, ...targets]);

    for (const target of uniqueTargets) {
      for (const action of actions) {
        codes.add(`${target}.${action}`);
        if (action === 'view') {
          codes.add(`${target}.read`);
        } else if (action === 'edit') {
          codes.add(`${target}.update`);
        } else if (action === 'update') {
          codes.add(`${target}.edit`);
        }
      }
    }
  }

  return Array.from(codes);
}
