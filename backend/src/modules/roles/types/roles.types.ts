export const ERP_MODULES = [
  'companies',
  'branches',
  'employees',
  'warehouses',
  'users',
  'roles',
  'permissions',
  'categories',
  'products',
  'inventory',
  'customers',
  'orders',
  'licenses',
  'integrations',
  'reports',
  'audit',
  'settings',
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
  const set = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue;
    }
    const clean = item.trim().toLowerCase();
    if (clean) {
      set.add(clean);
    }
  }
  return Array.from(set);
}

export function normalizeModulePermissions(raw: unknown): ModulePermissionsMap {
  if (!isPlainRecord(raw)) {
    return {};
  }

  const result: ModulePermissionsMap = {};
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
      result[cleanModule] = Array.from(actions);
    }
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
    modules: Array.from(moduleSet),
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

  if (
    role.modules.length > 0 &&
    !role.modules.includes('*') &&
    !role.modules.includes(moduleName)
  ) {
    return false;
  }

  const candidateModules = [role.permissions[moduleName], role.permissions['*']];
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
  const codes = new Set<string>();
  for (const [moduleName, actions] of Object.entries(permissions)) {
    for (const action of actions) {
      codes.add(`${moduleName}.${action}`);
      if (action === 'view') {
        codes.add(`${moduleName}.read`);
      } else if (action === 'edit') {
        codes.add(`${moduleName}.update`);
      } else if (action === 'update') {
        codes.add(`${moduleName}.edit`);
      }
    }
  }

  return Array.from(codes);
}
