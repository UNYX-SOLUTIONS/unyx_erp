'use client';

import { useState } from 'react';
import { Copy, Loader2, Mail, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { cn, getApiErrorMessage } from '@/lib/utils';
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
import {
  useInviteMember,
  usePendingInvitations,
  useRevokeInvitation,
  useTeamUsers,
} from '../hooks/useTeam';

const ROLE_BADGE_CLASS: Record<CompanyRole, string> = {
  OWNER: 'border-transparent bg-blue-600 text-white',
  ADMIN: 'border-transparent bg-indigo-100 text-indigo-700',
  MEMBER: 'border-transparent bg-slate-100 text-slate-600',
};

export function TeamSettings() {
  const { user } = useCurrentUser();
  const usersQuery = useTeamUsers();
  const invitationsQuery = usePendingInvitations();
  const inviteMember = useInviteMember();
  const revokeInvitation = useRevokeInvitation();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<CompanyRole>('MEMBER');

  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.isSuperAdmin;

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

  const handleInvite = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim()) {
      toast.error('Ingresa el correo del invitado');
      return;
    }
    inviteMember.mutate(
      { email: email.trim().toLowerCase(), role },
      {
        onSuccess: () => {
          setEmail('');
          setRole('MEMBER');
        },
      }
    );
  };

  const copyInviteLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Enlace de invitación copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  const pendingInvitations = invitationsQuery.data ?? [];
  const users = usersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Usuarios y equipo</h1>
        <p className="text-muted-foreground">
          Invita a tu equipo y administra los roles del espacio de trabajo.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="h-5 w-5" />
              Miembros del equipo
            </CardTitle>
            <CardDescription>
              {users.length} usuario{users.length === 1 ? '' : 's'} en esta empresa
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
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Rol</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Último acceso</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((member) => (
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
                        <Badge variant={member.isActive ? 'success' : 'secondary'}>
                          {member.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'Nunca'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <UserPlus className="h-5 w-5" />
                Invitar usuario
              </CardTitle>
              <CardDescription>
                Se enviará un correo con un enlace válido por 48 horas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleInvite} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="invite-email">Correo electrónico</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="colaborador@empresa.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Rol</Label>
                  <Select value={role} onValueChange={(value) => setRole(value as CompanyRole)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MEMBER">Miembro</SelectItem>
                      <SelectItem value="ADMIN">Administrador</SelectItem>
                      {user?.role === 'OWNER' || user?.isSuperAdmin ? (
                        <SelectItem value="OWNER">Propietario</SelectItem>
                      ) : null}
                    </SelectContent>
                  </Select>
                </div>
                {inviteMember.isError && (
                  <p className="text-xs font-medium text-rose-600">
                    {getApiErrorMessage(inviteMember.error, 'No se pudo crear la invitación')}
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={inviteMember.isPending}>
                  {inviteMember.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="mr-2 h-4 w-4" />
                  )}
                  Enviar invitación
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Invitaciones pendientes</CardTitle>
              <CardDescription>
                Comparte o revoca los enlaces de invitación activos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {invitationsQuery.isLoading ? (
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Cargando invitaciones...
                </div>
              ) : pendingInvitations.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  No hay invitaciones pendientes.
                </p>
              ) : (
                <ul className="space-y-3">
                  {pendingInvitations.map((invitation) => (
                    <li
                      key={invitation.id}
                      className={cn(
                        'rounded-lg border p-3',
                        invitation.expired && 'border-rose-100 bg-rose-50/50'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{invitation.email}</p>
                          <p className="text-xs text-muted-foreground">
                            {ROLE_LABELS[invitation.role]} · Expira{' '}
                            {formatDateTime(invitation.expiresAt)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Copiar enlace"
                            onClick={() => copyInviteLink(invitation.inviteUrl)}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Revocar invitación"
                            disabled={revokeInvitation.isPending}
                            onClick={() => revokeInvitation.mutate(invitation.id)}
                          >
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        </div>
                      </div>
                      {invitation.expired && (
                        <Badge variant="destructive" className="mt-2">
                          Expirada
                        </Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
