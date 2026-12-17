'use client';

import { useState } from 'react';
import { Loader2, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { formatDateTime, initials } from '@/lib/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
} from '../hooks/useTeam';
import type { WorkspaceMemberRole } from '../types/team-types';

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
  const canAssignCustomRole = user?.role === 'SYSTEM' || user?.role === 'OWNER';

  const usersQuery = useTeamUsers();
  const rolesQuery = useCompanyRoles(Boolean(canManage));
  const branchesQuery = useBranches();

  const createUser = useCreateTeamUser();
  const addMember = useAddWorkspaceMember();
  const removeMember = useRemoveWorkspaceMember();
  const assignCustomRole = useAssignCustomRole();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<WorkspaceMemberRole>('MEMBER');
  const [customRoleKey, setCustomRoleKey] = useState<string>(NONE_VALUE);
  const [branchId, setBranchId] = useState<string>(NONE_VALUE);

  const [existingEmail, setExistingEmail] = useState('');
  const [existingRole, setExistingRole] = useState<WorkspaceMemberRole>('MEMBER');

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
  const customRoles = (rolesQuery.data?.customRoles ?? []).filter((item) => item.isActive);
  const branches = branchesQuery.data ?? [];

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
        customRoleKey: customRoleKey !== NONE_VALUE ? customRoleKey : null,
        ...(branchId !== NONE_VALUE ? { branchId } : {}),
      },
      {
        onSuccess: () => {
          setFirstName('');
          setLastName('');
          setEmail('');
          setPassword('');
          setRole('MEMBER');
          setCustomRoleKey(NONE_VALUE);
          setBranchId(NONE_VALUE);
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
                      const canEditCustomRole =
                        canAssignCustomRole &&
                        member.role !== 'SYSTEM' &&
                        member.companyId === company?.id;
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
                                <SelectTrigger className="h-8 w-40">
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
                              <Badge variant="secondary">{member.customRoleKey}</Badge>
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
            <CardContent>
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
                  <Input
                    id="user-password"
                    type="password"
                    placeholder="Mínimo 8 caracteres"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Rol interno</Label>
                    <Select
                      value={role}
                      onValueChange={(value) => setRole(value as WorkspaceMemberRole)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MEMBER">Miembro</SelectItem>
                        <SelectItem value="ADMIN">Administrador</SelectItem>
                        {user?.role === 'OWNER' ||
                        user?.role === 'SYSTEM' ||
                        user?.isSuperAdmin ? (
                          <SelectItem value="OWNER">Propietario</SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Rol personalizado</Label>
                    <Select value={customRoleKey} onValueChange={setCustomRoleKey}>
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
                      {user?.role === 'OWNER' ||
                      user?.role === 'SYSTEM' ||
                      user?.isSuperAdmin ? (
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
    </div>
  );
}
