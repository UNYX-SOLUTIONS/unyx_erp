'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Building2, Eye, Loader2, Shield, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { CompanyStatus } from '@/features/auth/types/auth-types';
import { CompanyStatusBadge } from '@/features/platform/components/PlatformBadges';
import {
  usePlatformCompany,
  usePlatformPlans,
  useStartImpersonation,
  useUpdateCompany,
} from '@/features/platform/hooks/usePlatform';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '@/lib/formatters';
import { getApiErrorMessage } from '@/lib/utils';

export default function PlatformCompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const companyId = params.id;
  const { platformAdmin } = useCurrentUser();
  const companyQuery = usePlatformCompany(companyId);
  const plansQuery = usePlatformPlans(true);
  const updateCompany = useUpdateCompany(companyId);
  const startImpersonation = useStartImpersonation();

  const company = companyQuery.data?.data;
  const plans = plansQuery.data?.data ?? [];

  const [status, setStatus] = useState<CompanyStatus>('ACTIVE');
  const [planId, setPlanId] = useState<string>('none');

  useEffect(() => {
    if (!company) {
      return;
    }
    setStatus(company.status);
    setPlanId(company.plan?.id ?? 'none');
  }, [company]);

  const canChangeStatus =
    platformAdmin?.level === 'OWNER' || platformAdmin?.level === 'ADMIN';
  const canChangePlan =
    canChangeStatus || platformAdmin?.level === 'BILLING';
  const canImpersonate =
    canChangeStatus || platformAdmin?.level === 'SUPPORT';

  if (companyQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando empresa...
      </div>
    );
  }

  if (companyQuery.isError || !company) {
    return (
      <div className="space-y-4">
        <Link href="/platform" className="inline-flex items-center gap-1 text-sm text-slate-600">
          <ArrowLeft className="h-4 w-4" />
          Volver a empresas
        </Link>
        <Card>
          <CardContent className="py-10 text-sm text-rose-600">
            {getApiErrorMessage(companyQuery.error, 'No se pudo cargar la empresa')}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/platform"
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a empresas
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{company.name}</h1>
            <CompanyStatusBadge status={company.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {company.slug}
            {company.email ? ` · ${company.email}` : ''} · Alta {formatDate(company.createdAt)}
          </p>
        </div>
        {canImpersonate && (
          <Button
            onClick={() => startImpersonation.mutate({ companyId })}
            disabled={startImpersonation.isPending}
          >
            {startImpersonation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Eye className="mr-2 h-4 w-4" />
            )}
            Ver como propietario
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5" />
              Estado y plan
            </CardTitle>
            <CardDescription>
              Los cambios de estado suspenden las sesiones activas de la empresa.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Estado de la empresa
                </p>
                <div className="flex gap-2">
                  <Select
                    value={status}
                    onValueChange={(value) => setStatus(value as CompanyStatus)}
                    disabled={!canChangeStatus || updateCompany.isPending}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRIAL">Prueba</SelectItem>
                      <SelectItem value="ACTIVE">Activa</SelectItem>
                      <SelectItem value="SUSPENDED">Suspendida</SelectItem>
                      <SelectItem value="CANCELLED">Cancelada</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    disabled={
                      !canChangeStatus ||
                      status === company.status ||
                      updateCompany.isPending
                    }
                    onClick={() => updateCompany.mutate({ status })}
                  >
                    Guardar
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Plan asignado
                </p>
                <div className="flex gap-2">
                  <Select
                    value={planId}
                    onValueChange={setPlanId}
                    disabled={!canChangePlan || updateCompany.isPending}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sin plan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sin plan</SelectItem>
                      {plans.map((plan) => (
                        <SelectItem key={plan.id} value={plan.id}>
                          {plan.name} ({plan.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    disabled={
                      !canChangePlan ||
                      planId === (company.plan?.id ?? 'none') ||
                      updateCompany.isPending
                    }
                    onClick={() =>
                      updateCompany.mutate({ planId: planId === 'none' ? null : planId })
                    }
                  >
                    Asignar
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Plan actual</p>
                <p className="font-medium text-slate-900">
                  {company.plan ? `${company.plan.name} · ${company.plan.code}` : 'Sin plan'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Precio plan</p>
                <p className="font-medium text-slate-900">
                  {company.plan
                    ? `${formatCurrency(company.plan.priceMonthly, company.plan.currency)}/mes`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Fin de prueba</p>
                <p className="font-medium text-slate-900">
                  {company.trialEndsAt ? formatDateTime(company.trialEndsAt) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Invitaciones pendientes</p>
                <p className="font-medium text-slate-900">
                  {formatNumber(company.invitationCount)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="h-5 w-5" />
              Resumen
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Miembros activos</span>
              <span className="font-medium">{formatNumber(company.activeMembers)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Miembros visibles</span>
              <span className="font-medium">{formatNumber(company.memberships.length)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">ID interno</span>
              <span className="max-w-[150px] truncate font-mono text-xs" title={company.id}>
                {company.id}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5" />
            Miembros
          </CardTitle>
          <CardDescription>
            La impersonación es de solo lectura y queda registrada en la auditoría.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Último acceso</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {company.memberships.map((membership) => (
                <TableRow key={membership.id}>
                  <TableCell>
                    <p className="font-medium">
                      {membership.user.firstName} {membership.user.lastName}
                      {membership.isOwner && (
                        <Badge variant="outline" className="ml-2">
                          Owner
                        </Badge>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">{membership.user.email}</p>
                  </TableCell>
                  <TableCell className="text-sm">{membership.roleName}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        membership.status === 'ACTIVE'
                          ? 'success'
                          : membership.status === 'SUSPENDED'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {membership.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-slate-500">
                    {membership.user.lastLoginAt
                      ? formatDateTime(membership.user.lastLoginAt)
                      : 'Nunca'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canImpersonate || startImpersonation.isPending}
                      onClick={() =>
                        startImpersonation.mutate({
                          companyId,
                          userId: membership.userId,
                        })
                      }
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      Ver como
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Shield className="h-5 w-5" />
            Auditoría de plataforma
          </CardTitle>
        </CardHeader>
        <CardContent>
          {company.auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">Sin acciones registradas.</p>
          ) : (
            <div className="space-y-2">
              {company.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{log.action}</span>
                    <span className="text-xs text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {log.actor
                      ? `${log.actor.firstName} ${log.actor.lastName} (${log.actor.level})`
                      : 'Actor no disponible'}
                  </p>
                  {log.metadata && (
                    <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                      {JSON.stringify(log.metadata)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
