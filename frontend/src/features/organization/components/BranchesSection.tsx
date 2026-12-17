'use client';

import { useState } from 'react';
import { GitBranch, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useBranches, useCreateBranch, useDeleteBranch } from '../hooks/useOrganization';

export function BranchesSection() {
  const { user } = useCurrentUser();
  const branchesQuery = useBranches();
  const createBranch = useCreateBranch();
  const deleteBranch = useDeleteBranch();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const canManage =
    user?.role === 'SYSTEM' ||
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.isSuperAdmin;
  const branches = branchesQuery.data ?? [];

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!code.trim() || !name.trim()) {
      toast.error('Ingresa el código y el nombre de la rama');
      return;
    }

    createBranch.mutate(
      {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
      },
      {
        onSuccess: () => {
          setCode('');
          setName('');
          setAddress('');
          setPhone('');
          setEmail('');
        },
      }
    );
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <GitBranch className="h-5 w-5" />
            Ramas y sucursales
          </CardTitle>
          <CardDescription>
            {branches.length} rama{branches.length === 1 ? '' : 's'} registrada
            {branches.length === 1 ? '' : 's'} en esta empresa
          </CardDescription>
        </CardHeader>
        <CardContent>
          {branchesQuery.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando ramas...
            </div>
          ) : branchesQuery.isError ? (
            <p className="py-6 text-sm text-rose-600">
              {getApiErrorMessage(branchesQuery.error, 'No se pudieron cargar las ramas')}
            </p>
          ) : branches.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              No hay ramas creadas todavía. Crea la primera rama para poder asignar empleados.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Dirección</TableHead>
                  <TableHead>Empleados</TableHead>
                  <TableHead>Bodegas</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage && <TableHead className="text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.map((branch) => (
                  <TableRow key={branch.id}>
                    <TableCell className="font-mono text-xs font-semibold">{branch.code}</TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{branch.name}</p>
                        {(branch.phone || branch.email) && (
                          <p className="text-xs text-muted-foreground">
                            {[branch.phone, branch.email].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {branch.address || '—'}
                    </TableCell>
                    <TableCell>{branch.employeesCount}</TableCell>
                    <TableCell>{branch.warehousesCount}</TableCell>
                    <TableCell>
                      <Badge variant={branch.isActive ? 'success' : 'secondary'}>
                        {branch.isActive ? 'Activa' : 'Inactiva'}
                      </Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Eliminar rama"
                          disabled={deleteBranch.isPending}
                          onClick={() => deleteBranch.mutate(branch.id)}
                        >
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Plus className="h-5 w-5" />
              Crear rama / sucursal
            </CardTitle>
            <CardDescription>
              Agrega una nueva sede o sucursal a tu empresa para organizar bodegas y empleados.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="branch-code">Código</Label>
                <Input
                  id="branch-code"
                  placeholder="SUC-02"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="branch-name">Nombre de la rama</Label>
                <Input
                  id="branch-name"
                  placeholder="Sucursal Norte"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="branch-address">Dirección (opcional)</Label>
                <Input
                  id="branch-address"
                  placeholder="Av. Francisco de Orellana"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="branch-phone">Teléfono (opcional)</Label>
                  <Input
                    id="branch-phone"
                    placeholder="042000000"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="branch-email">Email (opcional)</Label>
                  <Input
                    id="branch-email"
                    type="email"
                    placeholder="sucursal@empresa.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={createBranch.isPending}>
                {createBranch.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                Crear rama
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
