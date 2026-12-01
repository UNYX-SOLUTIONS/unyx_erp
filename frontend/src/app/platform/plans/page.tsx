'use client';

import { useState } from 'react';
import { Layers, Loader2, Plus } from 'lucide-react';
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
import {
  useCreatePlan,
  usePlatformPlans,
  useUpdatePlan,
} from '@/features/platform/hooks/usePlatform';
import type { PlatformPlanSummary } from '@/features/platform/types/platform-types';
import { formatCurrency, formatNumber } from '@/lib/formatters';

function PlanRow({
  plan,
  canManage,
}: {
  plan: PlatformPlanSummary;
  canManage: boolean;
}) {
  const updatePlan = useUpdatePlan(plan.id);
  return (
    <TableRow>
      <TableCell>
        <p className="font-medium">{plan.name}</p>
        <p className="font-mono text-[11px] text-slate-500">{plan.code}</p>
      </TableCell>
      <TableCell>{formatCurrency(plan.priceMonthly, plan.currency)}</TableCell>
      <TableCell className="text-xs text-slate-500">
        {plan.limits
          ? Object.entries(plan.limits)
              .map(([key, value]) => `${key}: ${value ?? '∞'}`)
              .join(' · ')
          : 'Sin límites'}
      </TableCell>
      <TableCell>{formatNumber(plan.companiesCount)}</TableCell>
      <TableCell>
        <Badge variant={plan.isActive ? 'success' : 'secondary'}>
          {plan.isActive ? 'Activo' : 'Inactivo'}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        <Button
          size="sm"
          variant="outline"
          disabled={!canManage || updatePlan.isPending}
          onClick={() => updatePlan.mutate({ isActive: !plan.isActive })}
        >
          {updatePlan.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {plan.isActive ? 'Desactivar' : 'Activar'}
        </Button>
      </TableCell>
    </TableRow>
  );
}

export default function PlatformPlansPage() {
  const { platformAdmin } = useCurrentUser();
  const plansQuery = usePlatformPlans(true);
  const createPlan = useCreatePlan();
  const plans = plansQuery.data?.data ?? [];
  const canManage =
    platformAdmin?.level === 'OWNER' ||
    platformAdmin?.level === 'ADMIN' ||
    platformAdmin?.level === 'BILLING';

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('0');
  const [maxUsers, setMaxUsers] = useState('');
  const [maxWarehouses, setMaxWarehouses] = useState('');
  const [maxMonthlyOrders, setMaxMonthlyOrders] = useState('');

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createPlan.mutate(
      {
        code,
        name,
        description: description.trim() || null,
        priceMonthly: Number(price) || 0,
        limits: {
          maxUsers: maxUsers ? Number(maxUsers) : null,
          maxWarehouses: maxWarehouses ? Number(maxWarehouses) : null,
          maxMonthlyOrders: maxMonthlyOrders ? Number(maxMonthlyOrders) : null,
        },
      },
      {
        onSuccess: () => {
          setCode('');
          setName('');
          setDescription('');
          setPrice('0');
          setMaxUsers('');
          setMaxWarehouses('');
          setMaxMonthlyOrders('');
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Planes</h1>
        <p className="text-sm text-slate-500">
          Catálogo de planes y límites base por workspace. Los límites son metadata para la
          facturación; el enforcement se activará en una fase posterior.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Layers className="h-5 w-5" />
            Catálogo de planes
          </CardTitle>
          <CardDescription>{formatNumber(plans.length)} planes configurados</CardDescription>
        </CardHeader>
        <CardContent>
          {plansQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando planes...
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plan</TableHead>
                  <TableHead>Precio</TableHead>
                  <TableHead>Límites</TableHead>
                  <TableHead>Empresas</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((plan) => (
                  <PlanRow key={plan.id} plan={plan} canManage={canManage} />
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
              Nuevo plan
            </CardTitle>
            <CardDescription>
              Crea un plan con límites de usuarios, bodegas y pedidos mensuales.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="plan-code">Código</Label>
                  <Input
                    id="plan-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="GROWTH"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-name">Nombre</Label>
                  <Input
                    id="plan-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Growth"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-price">Precio mensual (USD)</Label>
                  <Input
                    id="plan-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-description">Descripción</Label>
                  <Input
                    id="plan-description"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Opcional"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="plan-users">Máx. usuarios</Label>
                  <Input
                    id="plan-users"
                    type="number"
                    min="0"
                    value={maxUsers}
                    onChange={(event) => setMaxUsers(event.target.value)}
                    placeholder="Sin límite"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-warehouses">Máx. bodegas</Label>
                  <Input
                    id="plan-warehouses"
                    type="number"
                    min="0"
                    value={maxWarehouses}
                    onChange={(event) => setMaxWarehouses(event.target.value)}
                    placeholder="Sin límite"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-orders">Máx. pedidos/mes</Label>
                  <Input
                    id="plan-orders"
                    type="number"
                    min="0"
                    value={maxMonthlyOrders}
                    onChange={(event) => setMaxMonthlyOrders(event.target.value)}
                    placeholder="Sin límite"
                  />
                </div>
              </div>
              <Button type="submit" disabled={createPlan.isPending || !code || !name}>
                {createPlan.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                Crear plan
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
