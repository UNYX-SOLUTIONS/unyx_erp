'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Save, Shield, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import {
  useCompanyRoles,
  useCreateCustomRole,
  useDeleteCustomRole,
  useRoleModules,
  useUpdateCustomRole,
} from '../hooks/useRoles';
import {
  ACTION_LABELS,
  MODULE_DESCRIPTIONS,
  MODULE_LABELS,
  SIDEBAR_MODULES,
  type CustomRoleItem,
  type ModulePermissionsMap,
  type PermissionAction,
} from '../types/roles-types';

const DEFAULT_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'update', 'delete'];
const SIDEBAR_MODULE_SET = new Set<string>(SIDEBAR_MODULES);

function filterSidebarPermissions(raw: ModulePermissionsMap | undefined): ModulePermissionsMap {
  if (!raw) {
    return {};
  }
  const next: ModulePermissionsMap = {};
  for (const mod of SIDEBAR_MODULES) {
    const actions = raw[mod];
    if (actions && actions.length > 0) {
      next[mod] = actions;
    }
  }
  return next;
}

export function RolesSettings() {
  const { user } = useCurrentUser();
  const canView =
    user?.role === 'SYSTEM' ||
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.isSuperAdmin;
  const canManage = user?.role === 'SYSTEM' || user?.role === 'OWNER';

  const modulesQuery = useRoleModules(Boolean(canView));
  const rolesQuery = useCompanyRoles(Boolean(canView));
  const createRole = useCreateCustomRole();
  const updateRole = useUpdateCustomRole();
  const deleteRole = useDeleteCustomRole();

  const roles = rolesQuery.data?.customRoles ?? [];
  const availableModules = useMemo(() => {
    const fromApi = modulesQuery.data?.modules ?? [];
    const allowed = new Set(fromApi.filter((item) => SIDEBAR_MODULE_SET.has(item)));
    if (allowed.size === 0) {
      return [...SIDEBAR_MODULES];
    }
    return SIDEBAR_MODULES.filter((mod) => allowed.has(mod));
  }, [modulesQuery.data?.modules]);
  const availableActions = modulesQuery.data?.actions ?? DEFAULT_ACTIONS;

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [name, setName] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [permissions, setPermissions] = useState<ModulePermissionsMap>({});

  const selectedRole: CustomRoleItem | null = useMemo(
    () => (isCreating ? null : roles.find((item) => item.key === selectedKey) ?? null),
    [isCreating, roles, selectedKey]
  );

  useEffect(() => {
    if (!isCreating && roles.length > 0 && !roles.some((item) => item.key === selectedKey)) {
      setSelectedKey(roles[0].key);
    }
  }, [isCreating, roles, selectedKey]);

  useEffect(() => {
    if (isCreating) {
      return;
    }
    if (selectedRole) {
      setName(selectedRole.name);
      setKeyInput(selectedRole.key);
      setDescription(selectedRole.description ?? '');
      setIsActive(selectedRole.isActive);
      setPermissions(filterSidebarPermissions(selectedRole.permissions));
    }
  }, [isCreating, selectedRole]);

  if (!canView) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Roles y permisos</h1>
          <p className="text-muted-foreground">Roles dinámicos y permisos por módulo</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Shield className="h-5 w-5" />
              Acceso restringido
            </CardTitle>
            <CardDescription>
              Solo el propietario (OWNER), administrador o SYSTEM pueden ver los roles.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const startCreate = () => {
    setIsCreating(true);
    setSelectedKey(null);
    setName('');
    setKeyInput('');
    setDescription('');
    setIsActive(true);
    setPermissions({});
  };

  const selectRole = (role: CustomRoleItem) => {
    setIsCreating(false);
    setSelectedKey(role.key);
  };

  const toggleAction = (moduleName: string, action: PermissionAction, checked: boolean) => {
    if (!canManage) {
      return;
    }
    setPermissions((prev) => {
      const current = new Set(prev[moduleName] ?? []);
      if (checked) {
        current.add(action);
      } else {
        current.delete(action);
      }
      const next = { ...prev };
      if (current.size === 0) {
        delete next[moduleName];
      } else {
        next[moduleName] = Array.from(current);
      }
      return next;
    });
  };

  const toggleModuleAll = (moduleName: string, checked: boolean) => {
    if (!canManage) {
      return;
    }
    setPermissions((prev) => {
      const next = { ...prev };
      if (checked) {
        next[moduleName] = [...availableActions];
      } else {
        delete next[moduleName];
      }
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error('Ingresa el nombre del rol');
      return;
    }

    const cleanedPermissions = filterSidebarPermissions(permissions);
    const modules = Object.keys(cleanedPermissions);
    if (isCreating || !selectedRole) {
      createRole.mutate(
        {
          ...(keyInput.trim() ? { key: keyInput.trim().toLowerCase() } : {}),
          name: name.trim(),
          description: description.trim() || null,
          isActive,
          modules,
          permissions: cleanedPermissions,
        },
        {
          onSuccess: (response) => {
            setIsCreating(false);
            setSelectedKey(response.data.key);
          },
        }
      );
      return;
    }

    updateRole.mutate({
      key: selectedRole.key,
      input: {
        name: name.trim(),
        description: description.trim() || null,
        isActive,
        modules,
        permissions: cleanedPermissions,
      },
    });
  };

  const isSaving = createRole.isPending || updateRole.isPending;
  const activeModulesCount = Object.keys(permissions).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Roles y permisos</h1>
          <p className="text-muted-foreground">
            Gestiona roles personalizados por compañía y sus permisos granulares por módulo.
          </p>
        </div>
        {canManage && (
          <Button type="button" onClick={startCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo rol personalizado
          </Button>
        )}
      </div>

      <Card className="border-blue-100 bg-blue-50/40 dark:border-blue-900/40 dark:bg-blue-950/20">
        <CardContent className="flex flex-wrap items-center gap-2 py-3 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Roles internos:</span>
          <Badge className="border-transparent bg-purple-600 text-white">SYSTEM</Badge>
          <span>Acceso total de soporte</span>
          <span>·</span>
          <Badge className="border-transparent bg-blue-600 text-white">OWNER</Badge>
          <span>Gestiona estos roles</span>
          <span>·</span>
          <Badge className="border-transparent bg-indigo-100 text-indigo-700">ADMIN</Badge>
          <span>·</span>
          <Badge variant="secondary">MEMBER + Rol personalizado</Badge>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Shield className="h-5 w-5" />
              Roles de la compañía
            </CardTitle>
            <CardDescription>
              {roles.length} rol{roles.length === 1 ? '' : 'es'} configurado
              {roles.length === 1 ? '' : 's'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {rolesQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando roles...
              </div>
            ) : rolesQuery.isError ? (
              <p className="py-4 text-sm text-rose-600">
                {getApiErrorMessage(rolesQuery.error, 'No se pudieron cargar los roles')}
              </p>
            ) : roles.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                No hay roles personalizados creados todavía.
              </p>
            ) : (
              roles.map((role) => {
                const isSelected = !isCreating && selectedKey === role.key;
                return (
                  <div
                    key={role.id}
                    className={cn(
                      'flex items-start justify-between gap-2 rounded-lg border p-3 transition-colors',
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                        : 'hover:bg-muted/40'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => selectRole(role)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{role.name}</span>
                        <Badge variant={role.isActive ? 'success' : 'secondary'}>
                          {role.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {role.key}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {role.modules.length} módulos · {role.assignedUsersCount} usuario
                        {role.assignedUsersCount === 1 ? '' : 's'}
                      </p>
                    </button>
                    {canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Eliminar rol"
                        disabled={deleteRole.isPending}
                        onClick={() => {
                          deleteRole.mutate(role.key, {
                            onSuccess: () => {
                              if (selectedKey === role.key) {
                                setSelectedKey(null);
                              }
                            },
                          });
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {isCreating || !selectedRole
                ? 'Crear rol personalizado'
                : `Editar rol: ${selectedRole.name}`}
            </CardTitle>
            <CardDescription>
              {canManage
                ? `Define el nombre y selecciona los módulos (${activeModulesCount} seleccionados) y acciones permitidas.`
                : 'Vista de solo lectura. Solo el OWNER de la compañía o SYSTEM puede editar roles.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="role-name">Nombre del rol</Label>
                  <Input
                    id="role-name"
                    placeholder="Bodeguero"
                    value={name}
                    disabled={!canManage}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role-key">Clave (key)</Label>
                  <Input
                    id="role-key"
                    placeholder="bodeguero (opcional)"
                    value={keyInput}
                    disabled={!canManage || Boolean(!isCreating && selectedRole)}
                    onChange={(event) => setKeyInput(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="role-description">Descripción (opcional)</Label>
                  <Input
                    id="role-description"
                    placeholder="Gestión de bodegas e inventario sin eliminación"
                    value={description}
                    disabled={!canManage}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Checkbox
                    id="role-active"
                    checked={isActive}
                    disabled={!canManage}
                    onCheckedChange={(checked) => setIsActive(checked === true)}
                  />
                  <Label htmlFor="role-active" className="cursor-pointer font-normal">
                    Rol activo para evaluación de permisos
                  </Label>
                </div>
              </div>

              {modulesQuery.isLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Cargando módulos disponibles...
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Módulo</TableHead>
                        <TableHead className="text-center">Todo</TableHead>
                        {availableActions.map((action) => (
                          <TableHead key={action} className="text-center">
                            {ACTION_LABELS[action] ?? action}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {availableModules.map((moduleName) => {
                        const moduleActions = permissions[moduleName] ?? [];
                        const allChecked =
                          availableActions.length > 0 &&
                          availableActions.every((action) => moduleActions.includes(action));

                        return (
                          <TableRow key={moduleName}>
                            <TableCell className="font-medium">
                              <div className="flex flex-col">
                                <span className="flex items-center gap-2">
                                  <span>{MODULE_LABELS[moduleName] ?? moduleName}</span>
                                  <span className="font-mono text-[11px] font-normal text-muted-foreground">
                                    {moduleName}
                                  </span>
                                </span>
                                {MODULE_DESCRIPTIONS[moduleName] && (
                                  <span className="mt-0.5 text-xs font-normal text-muted-foreground">
                                    {MODULE_DESCRIPTIONS[moduleName]}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-center">
                              <Checkbox
                                checked={allChecked}
                                disabled={!canManage}
                                onCheckedChange={(checked) =>
                                  toggleModuleAll(moduleName, checked === true)
                                }
                              />
                            </TableCell>
                            {availableActions.map((action) => (
                              <TableCell key={action} className="text-center">
                                <Checkbox
                                  checked={moduleActions.includes(action)}
                                  disabled={!canManage}
                                  onCheckedChange={(checked) =>
                                    toggleAction(moduleName, action, checked === true)
                                  }
                                />
                              </TableCell>
                            ))}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              {canManage && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" disabled={isSaving}>
                    {isSaving ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {isCreating || !selectedRole ? 'Crear rol y permisos' : 'Guardar cambios'}
                  </Button>
                  {isCreating && roles.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => selectRole(roles[0])}
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
