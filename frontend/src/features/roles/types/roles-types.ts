export type PermissionAction = 'view' | 'create' | 'edit' | 'update' | 'delete';

export type ModulePermissionsMap = Record<string, PermissionAction[]>;

export interface CustomRoleItem {
  id: string;
  companyId: string;
  key: string;
  name: string;
  description: string | null;
  modules: string[];
  permissions: ModulePermissionsMap;
  isActive: boolean;
  assignedUsersCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyRolesResponse {
  companyId: string;
  customRoles: CustomRoleItem[];
}

export interface AvailableModulesResponse {
  modules: string[];
  actions: PermissionAction[];
}

export interface CreateCustomRolePayload {
  companyId?: string;
  key?: string;
  name: string;
  description?: string | null;
  modules?: string[];
  permissions?: ModulePermissionsMap;
  isActive?: boolean;
}

export interface UpdateCustomRolePayload {
  companyId?: string;
  name?: string;
  description?: string | null;
  modules?: string[];
  permissions?: ModulePermissionsMap;
  isActive?: boolean;
}

export interface SetRolePermissionsPayload {
  companyId?: string;
  modules?: string[];
  permissions: ModulePermissionsMap;
}

export interface AssignCustomRolePayload {
  companyId?: string;
  customRoleKey: string | null;
}

export const SIDEBAR_MODULES = ['warehouses', 'orders', 'logistics'] as const;

export const MODULE_LABELS: Record<string, string> = {
  warehouses: 'Bodegas',
  orders: 'Pedidos',
  logistics: 'Logística',
};

export const MODULE_DESCRIPTIONS: Record<string, string> = {
  warehouses:
    'Inventario, productos, categorías, picking, movimientos, transferencias, conteos y ubicaciones.',
  orders: 'Listado, creación, edición y seguimiento de pedidos.',
  logistics: 'Despachos y entregas, agenda e incidencias.',
};

export const ACTION_LABELS: Record<PermissionAction, string> = {
  view: 'Ver',
  create: 'Crear',
  edit: 'Editar',
  update: 'Actualizar',
  delete: 'Eliminar',
};
