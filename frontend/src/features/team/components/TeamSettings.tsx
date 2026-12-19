'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Power,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { formatDateTime, initials } from '@/lib/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import { ROLE_LABELS, type CompanyRole } from '@/features/auth/types/auth-types';
import { useBranches } from '@/features/organization/hooks/useOrganization';
import { useAssignCustomRole, useCompanyRoles } from '@/features/roles/hooks/useRoles';
import {
  useAddWorkspaceMember,
  useCreateTeamUser,
  useRemoveWorkspaceMember,
  useTeamUsers,
  useUpdateTeamUser,
} from '../hooks/useTeam';
import type { TeamUser, WorkspaceMemberRole } from '../types/team-types';

const ROLE_BADGE_CLASS: Record<CompanyRole, string> = {
  SYSTEM: 'border-transparent bg-purple-600 text-white',
  OWNER: 'border-transparent bg-blue-600 text-white',
  ADMIN: 'border-transparent bg-indigo-100 text-indigo-700',
  MEMBER: 'border-transparent bg-slate-100 text-slate-600',
};

const NONE_VALUE = '__none__';

export function TeamSettings() {
  const { user, company } = useCurrentUser();
  const canManage =
    user?.role === 'SYSTEM' ||
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.isSuperAdmin;
  const actorIsOwnerOrSystem =
    user?.role === 'SYSTEM' || user?.role === 'OWNER' || Boolean(user?.isSuperAdmin);

  const usersQuery = useTeamUsers();
  const rolesQuery = useCompanyRoles(Boolean(canManage));
  const branchesQuery = useBranches();

  const createUser = useCreateTeamUser();
  const updateUser = useUpdateTeamUser();
  const addMember = useAddWorkspaceMember();
  const removeMember = useRemoveWorkspaceMember();
  const assignCustomRole = useAssignCustomRole();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [role, setRole] = useState<WorkspaceMemberRole>('MEMBER');
  const [customRoleKey, setCustomRoleKey] = useState<string>(NONE_VALUE);
  const [branchId, setBranchId] = useState<string>(NONE_VALUE);
  const [lastCreated, setLastCreated] = useState<{
    email: string;
    username: string;
    fullName: string;
  } | null>(null);

  const [existingEmail, setExistingEmail] = useState('');
  const [existingRole, setExistingRole] = useState<WorkspaceMemberRole>('MEMBER');

  const [resetTarget, setResetTarget] = useState<TeamUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const allCustomRoles = useMemo(
    () => rolesQuery.data?.customRoles ?? [],
    [rolesQuery.data?.customRoles]
  );
  const customRoleNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of allCustomRoles) {
      map.set(item.key, item.name);
    }
    return map;
  }, [allCustomRoles]);

  if (!canManage) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Usuarios y equipo</h1>
          <p className="text-muted-foreground">Administra los usuarios de tu empresa</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Shield className="h-5 w-5" />
              Acceso restringido
            </CardTitle>
            <CardDescription>
              Solo los propietarios y administradores pueden gestionar el equipo.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const users = usersQuery.data ?? [];
  const customRoles = allCustomRoles.filter((item) => item.isActive);
  const branches = branchesQuery.data ?? [];

  const handleCopyCredentials = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado al portapapeles`);
    } catch {
      toast.error('No se pudo copiar al portapapeles');
    }
  };

  const handleCreateUser = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !email.trim() || password.length < 8) {
      toast.error('Completa nombre, apellido, correo y contraseña (mínimo 8 caracteres)');
      return;
    }

    createUser.mutate(
      {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        customRoleKey: role === 'MEMBER' && customRoleKey !== NONE_VALUE ? customRoleKey : null,
        ...(branchId !== NONE_VALUE ? { branchId } : {}),
      },
      {
        onSuccess: (response) => {
          setLastCreated({
            email: response.data.email,
            username: response.data.username,
            fullName: `${response.data.firstName} ${response.data.lastName}`,
          });
          setFirstName('');
          setLastName('');
          setEmail('');
          setPassword('');
          setShowCreatePassword(false);
          setRole('MEMBER');
          setCustomRoleKey(NONE_VALUE);
          setBranchId(NONE_VALUE);
        },
      }
    );
  };

  const handleResetPassword = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetTarget) {
      return;
    }
    if (newPassword.length < 8) {
      toast.error('La nueva contraseña debe tener al menos 8 caracteres');
      return;
    }
    updateUser.mutate(
      { userId: resetTarget.id, input: { password: newPassword } },
      {
        onSuccess: () => {
          setResetTarget(null);
          setNewPassword('');
          setShowNewPassword(false);
        },
      }
    );
  };

  const handleAddExisting = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!company?.id) {
      toast.error('No hay una empresa activa seleccionada');
      return;
    }
    if (!existingEmail.trim()) {
      toast.error('Ingresa el correo del usuario existente');
      return;
    }

    addMember.mutate(
      {
        companyId: company.id,
        email: existingEmail.trim().toLowerCase(),
        role: existingRole,
      },
      {
        onSuccess: () => {
          setExistingEmail('');
          setExistingRole('MEMBER');
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Usuarios y equipo</h1>
        <p className="text-muted-foreground">
          Crea usuarios, asígnalos a una sucursal y vincula roles personalizados de la compañía.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="h-5 w-5" />
              Miembros del equipo
            </CardTitle>
            <CardDescription>
              {users.length} usuario{users.length === 1 ? '' : 's'} en este espacio de trabajo
            </CardDescription>
          </CardHeader>
          <CardContent>
            {usersQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando usuarios...
              </div>
            ) : usersQuery.isError ? (
              <p className="py-6 text-sm text-rose-600">
                {getApiErrorMessage(usersQuery.error, 'No se pudieron cargar los usuarios')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Rol interno</TableHead>
                      <TableHead>Rol personalizado</TableHead>
                      <TableHead>Rama</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Último acceso</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((member) => {
                      const canManageTarget =
                        member.role !== 'SYSTEM' &&
                        (actorIsOwnerOrSystem || member.role !== 'OWNER');
                      const canEditCustomRole =
                        canManage &&
                        member.role === 'MEMBER' &&
                        member.companyId === company?.id;
                      const canToggleActive = canManageTarget && member.id !== user?.id;
                      const canRemoveMember =
                        Boolean(company?.id) &&
                        member.id !== user?.id &&
                        member.role !== 'SYSTEM';

                      return (
                        <TableRow key={member.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                                {initials(member.firstName, member.lastName)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-medium">
                                  {member.firstName} {member.lastName}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {member.email}
                                </p>
                                <p className="truncate font-mono text-[11px] text-muted-foreground">
                                  @{member.username}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={ROLE_BADGE_CLASS[member.role]}>
                              {ROLE_LABELS[member.role]}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {canEditCustomRole ? (
                              <Select
                                value={member.customRoleKey ?? NONE_VALUE}
                                disabled={assignCustomRole.isPending}
                                onValueChange={(nextKey) => {
                                  assignCustomRole.mutate({
                                    userId: member.id,
                                    customRoleKey: nextKey === NONE_VALUE ? null : nextKey,
                                  });
                                }}
                              >
                                <SelectTrigger className="h-8 w-44">
                                  <SelectValue placeholder="Sin rol custom" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={NONE_VALUE}>Sin rol personalizado</SelectItem>
                                  {customRoles.map((customRole) => (
                                    <SelectItem key={customRole.key} value={customRole.key}>
                                      {customRole.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : member.customRoleKey ? (
                              <Badge variant="secondary">
                                {customRoleNameByKey.get(member.customRoleKey) ??
                                  member.customRoleKey}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {member.employee?.branchName ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant={member.isActive ? 'success' : 'secondary'}>
                              {member.isActive ? 'Activo' : 'Inactivo'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'Nunca'}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {canManageTarget && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  title="Cambiar contraseña"
                                  disabled={updateUser.isPending}
                                  onClick={() => {
                                    setResetTarget(member);
                                    setNewPassword('');
                                    setShowNewPassword(false);
                                  }}
                                >
                                  <KeyRound className="h-4 w-4 text-blue-600" />
                                </Button>
                              )}
                              {canToggleActive && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  title={member.isActive ? 'Desactivar usuario' : 'Activar usuario'}
                                  disabled={updateUser.isPending}
                                  onClick={() =>
                                    updateUser.mutate({
                                      userId: member.id,
                                      input: { isActive: !member.isActive },
                                    })
                                  }
                                >
                                  <Power
                                    className={
                                      member.isActive
                                        ? 'h-4 w-4 text-emerald-600'
                                        : 'h-4 w-4 text-slate-400'
                                    }
                                  />
                                </Button>
                              )}
                              {canRemoveMember && company?.id && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  title="Quitar del espacio de trabajo"
                                  disabled={removeMember.isPending}
                                  onClick={() =>
                                    removeMember.mutate({
                                      companyId: company.id,
                                      userId: member.id,
                                    })
                                  }
                                >
                                  <Trash2 className="h-4 w-4 text-rose-600" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <UserPlus className="h-5 w-5" />
                Crear usuario
              </CardTitle>
              <CardDescription>
                Registra un usuario nuevo en la empresa y asígnale rol y sucursal.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {lastCreated && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold">
                        {lastCreated.fullName} ya puede iniciar sesión en /login
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono">Correo: {lastCreated.email}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs text-emerald-700 hover:bg-emerald-100"
                          onClick={() => handleCopyCredentials(lastCreated.email, 'Correo')}
                        >
                          <Copy className="mr-1 h-3 w-3" />
                          Copiar
                        </Button>
                      </div>
                      <p className="font-mono">Usuario: @{lastCreated.username}</p>
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="user-first-name">Nombre</Label>
                    <Input
                      id="user-first-name"
                      placeholder="Ana"
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="user-last-name">Apellido</Label>
                    <Input
                      id="user-last-name"
                      placeholder="Torres"
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="user-email">Correo electrónico</Label>
                  <Input
                    id="user-email"
                    type="email"
                    placeholder="colaborador@empresa.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="user-password">Contraseña</Label>
                  <div className="relative">
                    <Input
                      id="user-password"
                      type={showCreatePassword ? 'text' : 'password'}
                      placeholder="Mínimo 8 caracteres"
                      className="pr-10"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={showCreatePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      onClick={() => setShowCreatePassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showCreatePassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Rol interno</Label>
                    <Select
                      value={role}
                      onValueChange={(value) => {
                        const nextRole = value as WorkspaceMemberRole;
                        setRole(nextRole);
                        if (nextRole !== 'MEMBER') {
                          setCustomRoleKey(NONE_VALUE);
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MEMBER">Miembro</SelectItem>
                        <SelectItem value="ADMIN">Administrador</SelectItem>
                        {actorIsOwnerOrSystem ? (
                          <SelectItem value="OWNER">Propietario</SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Rol personalizado</Label>
                    <Select
                      value={role === 'MEMBER' ? customRoleKey : NONE_VALUE}
                      disabled={role !== 'MEMBER'}
                      onValueChange={setCustomRoleKey}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Opcional" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_VALUE}>Sin rol personalizado</SelectItem>
                        {customRoles.map((customRole) => (
                          <SelectItem key={customRole.key} value={customRole.key}>
                            {customRole.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {role !== 'MEMBER' && (
                  <p className="text-[11px] text-muted-foreground">
                    Los roles personalizados solo aplican al rol interno Miembro (MEMBER).
                  </p>
                )}
                <div className="space-y-1.5">
                  <Label>Sucursal / Rama (opcional)</Label>
                  <Select value={branchId} onValueChange={setBranchId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Sin sucursal" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>Sin asignar</SelectItem>
                      {branches.map((branch) => (
                        <SelectItem key={branch.id} value={branch.id}>
                          {branch.code} · {branch.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" className="w-full" disabled={createUser.isPending}>
                  {createUser.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="mr-2 h-4 w-4" />
                  )}
                  Crear usuario
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Agregar usuario existente</CardTitle>
              <CardDescription>
                Vincula una cuenta ya registrada en el sistema a este espacio de trabajo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddExisting} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="existing-user-email">Correo del usuario</Label>
                  <Input
                    id="existing-user-email"
                    type="email"
                    placeholder="usuario@otraempresa.com"
                    value={existingEmail}
                    onChange={(event) => setExistingEmail(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Rol en este workspace</Label>
                  <Select
                    value={existingRole}
                    onValueChange={(value) => setExistingRole(value as WorkspaceMemberRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MEMBER">Miembro</SelectItem>
                      <SelectItem value="ADMIN">Administrador</SelectItem>
                      {actorIsOwnerOrSystem ? (
                        <SelectItem value="OWNER">Propietario</SelectItem>
                      ) : null}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" variant="outline" className="w-full" disabled={addMember.isPending}>
                  {addMember.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Users className="mr-2 h-4 w-4" />
                  )}
                  Agregar al workspace
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setResetTarget(null);
            setNewPassword('');
            setShowNewPassword(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cambiar contraseña</DialogTitle>
            <DialogDescription>
              Define una nueva contraseña para{' '}
              <span className="font-medium text-foreground">
                {resetTarget ? `${resetTarget.firstName} ${resetTarget.lastName}` : ''}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-password-input">Nueva contraseña</Label>
              <div className="relative">
                <Input
                  id="reset-password-input"
                  type={showNewPassword ? 'text' : 'password'}
                  placeholder="Mínimo 8 caracteres"
                  className="pr-10"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
                <button
                  type="button"
                  aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setResetTarget(null);
                  setNewPassword('');
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={updateUser.isPending || newPassword.length < 8}>
                {updateUser.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar contraseña
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
