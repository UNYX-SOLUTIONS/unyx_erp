'use client';

import { useEffect, useState } from 'react';
import { Building2, Loader2, Plus, RefreshCw, Trash2, Warehouse as WarehouseIcon } from 'lucide-react';
import { toast } from 'sonner';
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
import { ContificoStatusBadge } from '@/features/warehouse/components/ContificoStatusBadge';
import { usePermission } from '@/hooks/usePermission';
import { getApiErrorMessage } from '@/lib/utils';
import {
  useCreateWarehouse,
  useDeleteWarehouse,
  useSyncContificoWarehouses,
  useWarehouseOptions,
  useWarehouses,
} from '../hooks/useWarehouses';
import type { Warehouse, WarehouseStatus } from '../types/warehouse-types';

const STATUS_BADGE: Record<
  WarehouseStatus,
  { label: string; variant: 'success' | 'warning' | 'secondary' }
> = {
  ACTIVE: { label: 'Activa', variant: 'success' },
  MAINTENANCE: { label: 'Mantenimiento', variant: 'warning' },
  INACTIVE: { label: 'Inactiva', variant: 'secondary' },
};

const SELECT_CLASS =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

export function CompanyWarehousesManager() {
  const { user, company } = useCurrentUser();
  const { can } = usePermission();

  const isPrivileged =
    user?.role === 'SYSTEM' ||
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.isSuperAdmin;
  const canCreate = isPrivileged || can('warehouses.create');
  const canDelete = isPrivileged || can('warehouses.delete');

  const warehousesQuery = useWarehouses({ page: 1, limit: 100 });
  const optionsQuery = useWarehouseOptions(canCreate);
  const createWarehouse = useCreateWarehouse();
  const deleteWarehouse = useDeleteWarehouse();
  const syncContifico = useSyncContificoWarehouses();

  const branches = optionsQuery.data?.data.branches ?? [];
  const users = optionsQuery.data?.data.users ?? [];
  const warehouses = warehousesQuery.data?.data.items ?? [];

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [branchId, setBranchId] = useState('');
  const [responsibleUserId, setResponsibleUserId] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  useEffect(() => {
    if (!branchId && branches.length > 0 && branches[0]) {
      setBranchId(branches[0].id);
    }
  }, [branchId, branches]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();
    if (!trimmedCode || !trimmedName) {
      toast.error('Ingresa el código y el nombre de la bodega.');
      return;
    }

    createWarehouse.mutate(
      {
        code: trimmedCode,
        name: trimmedName,
        ...(branchId ? { branchId } : {}),
        responsibleUserId: responsibleUserId || null,
        city: city.trim() || null,
        address: address.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        capacityM2: 0,
        occupiedM2: 0,
        zonesCount: 0,
        status: 'ACTIVE',
        isDefault,
      },
      {
        onSuccess: () => {
          setCode('');
          setName('');
          setResponsibleUserId('');
          setCity('');
          setAddress('');
          setPhone('');
          setEmail('');
          setIsDefault(false);
        },
      }
    );
  };

  const handleDelete = (warehouse: Warehouse) => {
    if (!window.confirm(`¿Eliminar la bodega "${warehouse.name}" (${warehouse.code})?`)) {
      return;
    }
    deleteWarehouse.mutate(warehouse.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bodegas</h1>
          <p className="text-muted-foreground">
            Crea y administra las bodegas vinculadas a la empresa activa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ContificoStatusBadge />
          {canCreate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncContifico.isPending}
              onClick={() => syncContifico.mutate()}
              className="gap-1.5"
            >
              <RefreshCw
                className={syncContifico.isPending ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
              />
              {syncContifico.isPending
                ? 'Sincronizando...'
                : 'Sincronizar desde Contífico'}
            </Button>
          )}
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-muted-foreground">Empresa:</span>
            <span className="font-semibold text-foreground">
              {company?.name ?? 'Sin empresa'}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <WarehouseIcon className="h-5 w-5" />
              Bodegas registradas
            </CardTitle>
            <CardDescription>
              {warehouses.length} bodega{warehouses.length === 1 ? '' : 's'} registrada
              {warehouses.length === 1 ? '' : 's'} en {company?.name ?? 'esta empresa'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {warehousesQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando bodegas...
              </div>
            ) : warehousesQuery.isError ? (
              <p className="py-6 text-sm text-rose-600">
                {getApiErrorMessage(warehousesQuery.error, 'No se pudieron cargar las bodegas')}
              </p>
            ) : warehouses.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">
                No hay bodegas creadas todavía para {company?.name ?? 'esta empresa'}. Crea la
                primera usando el formulario.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Sucursal / Rama</TableHead>
                      <TableHead>Estado</TableHead>
                      {canDelete && <TableHead className="text-right">Acciones</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {warehouses.map((warehouse) => {
                      const statusMeta = STATUS_BADGE[warehouse.status];
                      const locationSubtitle = [warehouse.city, warehouse.address]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <TableRow key={warehouse.id}>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-semibold">
                                {warehouse.code}
                              </span>
                              {warehouse.isDefault && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Principal
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <p className="font-medium">{warehouse.name}</p>
                              {locationSubtitle && (
                                <p className="text-xs text-muted-foreground">{locationSubtitle}</p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {warehouse.branch?.name ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                          </TableCell>
                          {canDelete && (
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title="Eliminar bodega"
                                disabled={deleteWarehouse.isPending}
                                onClick={() => handleDelete(warehouse)}
                              >
                                <Trash2 className="h-4 w-4 text-rose-600" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {canCreate && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Plus className="h-5 w-5" />
                Crear bodega
              </CardTitle>
              <CardDescription>
                La nueva bodega quedará anexada a la empresa activa y su sucursal seleccionada.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Empresa</Label>
                  <Input value={company?.name ?? 'Sin empresa'} disabled readOnly />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="quick-wh-branch">Sucursal / Rama</Label>
                  <select
                    id="quick-wh-branch"
                    value={branchId}
                    onChange={(event) => setBranchId(event.target.value)}
                    className={SELECT_CLASS}
                  >
                    {branches.length === 0 && (
                      <option value="">Sede Central (se creará automáticamente)</option>
                    )}
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.code} · {branch.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-wh-code">Código *</Label>
                    <Input
                      id="quick-wh-code"
                      placeholder="BOD-01"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="quick-wh-name">Nombre *</Label>
                    <Input
                      id="quick-wh-name"
                      placeholder="Bodega Principal"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-wh-city">Ciudad</Label>
                    <Input
                      id="quick-wh-city"
                      placeholder="Guayaquil"
                      value={city}
                      onChange={(event) => setCity(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-wh-address">Dirección</Label>
                    <Input
                      id="quick-wh-address"
                      placeholder="Av. Principal 123"
                      value={address}
                      onChange={(event) => setAddress(event.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="quick-wh-responsible">Responsable (opcional)</Label>
                  <select
                    id="quick-wh-responsible"
                    value={responsibleUserId}
                    onChange={(event) => setResponsibleUserId(event.target.value)}
                    className={SELECT_CLASS}
                  >
                    <option value="">Sin asignar</option>
                    {users.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.firstName} {member.lastName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-wh-phone">Teléfono</Label>
                    <Input
                      id="quick-wh-phone"
                      placeholder="+593 99 000 0000"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-wh-email">Correo</Label>
                    <Input
                      id="quick-wh-email"
                      type="email"
                      placeholder="bodega@empresa.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(event) => setIsDefault(event.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Marcar como bodega principal de la empresa
                </label>

                <Button type="submit" className="w-full" disabled={createWarehouse.isPending}>
                  {createWarehouse.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="mr-2 h-4 w-4" />
                  )}
                  Crear bodega
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
