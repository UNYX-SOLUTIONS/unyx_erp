'use client';

import { useEffect, useState } from 'react';
import { Loader2, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { initials } from '@/lib/formatters';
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
import {
  useBranches,
  useCreateEmployee,
  useDeleteEmployee,
  useEmployees,
  useUpdateEmployee,
} from '../hooks/useOrganization';

const ALL_BRANCHES_VALUE = '__all__';

export function EmployeesManagement() {
  const { user } = useCurrentUser();
  const [filterBranchId, setFilterBranchId] = useState<string>(ALL_BRANCHES_VALUE);
  const branchesQuery = useBranches();
  const employeesQuery = useEmployees(
    filterBranchId !== ALL_BRANCHES_VALUE ? { branchId: filterBranchId } : undefined
  );

  const createEmployee = useCreateEmployee();
  const updateEmployee = useUpdateEmployee();
  const deleteEmployee = useDeleteEmployee();

  const [branchId, setBranchId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [identification, setIdentification] = useState('');
  const [position, setPosition] = useState('');

  const canManage =
    user?.role === 'SYSTEM' ||
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.isSuperAdmin;
  const branches = branchesQuery.data ?? [];
  const employees = employeesQuery.data ?? [];

  useEffect(() => {
    if (!branchId && branches.length > 0) {
      setBranchId(branches[0].id);
    }
  }, [branchId, branches]);

  const handleCreate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!branchId) {
      toast.error('Selecciona una rama para asignar al empleado');
      return;
    }
    if (!firstName.trim() || !lastName.trim()) {
      toast.error('Ingresa nombre y apellido del empleado');
      return;
    }

    createEmployee.mutate(
      {
        branchId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        identification: identification.trim() || null,
        position: position.trim() || null,
      },
      {
        onSuccess: () => {
          setFirstName('');
          setLastName('');
          setIdentification('');
          setPosition('');
        },
      }
    );
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="h-5 w-5" />
              Empleados por rama
            </CardTitle>
            <CardDescription>
              {employees.length} empleado{employees.length === 1 ? '' : 's'} registrado
              {employees.length === 1 ? '' : 's'}
            </CardDescription>
          </div>
          <div className="w-full sm:w-60">
            <Select value={filterBranchId} onValueChange={setFilterBranchId}>
              <SelectTrigger>
                <SelectValue placeholder="Filtrar por rama" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_BRANCHES_VALUE}>Todas las ramas</SelectItem>
                {branches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.code} · {branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {employeesQuery.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando empleados...
            </div>
          ) : employeesQuery.isError ? (
            <p className="py-6 text-sm text-rose-600">
              {getApiErrorMessage(employeesQuery.error, 'No se pudieron cargar los empleados')}
            </p>
          ) : employees.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              No hay empleados registrados para este filtro.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Identificación</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Rama / Sucursal</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage && <TableHead className="text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((employee) => (
                  <TableRow key={employee.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                          {initials(employee.firstName, employee.lastName)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {employee.firstName} {employee.lastName}
                          </p>
                          {employee.user && (
                            <p className="truncate text-xs text-muted-foreground">
                              {employee.user.email}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {employee.identification || '—'}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {employee.position || '—'}
                    </TableCell>
                    <TableCell>
                      {canManage && branches.length > 0 ? (
                        <Select
                          value={employee.branchId}
                          disabled={updateEmployee.isPending}
                          onValueChange={(nextBranchId) => {
                            if (nextBranchId !== employee.branchId) {
                              updateEmployee.mutate({
                                id: employee.id,
                                input: { branchId: nextBranchId },
                              });
                            }
                          }}
                        >
                          <SelectTrigger className="h-8 w-48">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {branches.map((branch) => (
                              <SelectItem key={branch.id} value={branch.id}>
                                {branch.code} · {branch.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge variant="secondary">
                          {employee.branch.code} · {employee.branch.name}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={employee.isActive ? 'success' : 'secondary'}>
                        {employee.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Eliminar empleado"
                          disabled={deleteEmployee.isPending}
                          onClick={() => deleteEmployee.mutate(employee.id)}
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
              <UserPlus className="h-5 w-5" />
              Crear empleado
            </CardTitle>
            <CardDescription>
              Cada empleado se crea asignado directamente a una rama/sucursal de la empresa.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {branches.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Primero crea al menos una rama en la pestaña de Ramas o en Configuración de empresa
                para poder asignar empleados.
              </p>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="employee-branch">Rama asignada</Label>
                  <Select value={branchId} onValueChange={setBranchId}>
                    <SelectTrigger id="employee-branch">
                      <SelectValue placeholder="Selecciona una rama" />
                    </SelectTrigger>
                    <SelectContent>
                      {branches.map((branch) => (
                        <SelectItem key={branch.id} value={branch.id}>
                          {branch.code} · {branch.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="employee-first-name">Nombre</Label>
                    <Input
                      id="employee-first-name"
                      placeholder="Carlos"
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="employee-last-name">Apellido</Label>
                    <Input
                      id="employee-last-name"
                      placeholder="Mendoza"
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="employee-id-doc">Identificación (opcional)</Label>
                    <Input
                      id="employee-id-doc"
                      placeholder="0912345678"
                      value={identification}
                      onChange={(event) => setIdentification(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="employee-position">Cargo (opcional)</Label>
                    <Input
                      id="employee-position"
                      placeholder="Jefe de Bodega"
                      value={position}
                      onChange={(event) => setPosition(event.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={createEmployee.isPending || !branchId}
                >
                  {createEmployee.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="mr-2 h-4 w-4" />
                  )}
                  Crear empleado en rama
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
