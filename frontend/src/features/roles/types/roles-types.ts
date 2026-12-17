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

export const MODULE_LABELS: Record<string, string> = {
  companies: 'Empresas',
  branches: 'Ramas / Sucursales',
  employees: 'Empleados',
  warehouses: 'Bodegas',
  users: 'Usuarios',
  roles: 'Roles',
  permissions: 'Permisos',
  categories: 'Categorías',
  products: 'Productos',
  inventory: 'Inventario',
  customers: 'Clientes',
  orders: 'Pedidos',
  licenses: 'Licencias',
  integrations: 'Integraciones',
  reports: 'Reportes',
  audit: 'Auditoría',
  settings: 'Configuración',
};

export const ACTION_LABELS: Record<PermissionAction, string> = {
  view: 'Ver',
  create: 'Crear',
  edit: 'Editar',
  update: 'Actualizar',
  delete: 'Eliminar',
};
