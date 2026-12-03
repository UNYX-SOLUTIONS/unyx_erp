'use client';

import Link from 'next/link';
import { CreditCard, FileText, Loader2, Mail, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import { InvoiceStatusBadge } from '@/features/billing/components/InvoiceStatusBadge';
import { SubscriptionStatusBadge } from '@/features/billing/components/SubscriptionStatusBadge';
import {
  useTenantInvoices,
  useTenantSubscription,
  useUpdateTenantSubscription,
} from '@/features/billing/hooks/useBilling';
import { CompanyStatusBadge } from '@/features/platform/components/PlatformBadges';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/formatters';
import { getApiErrorMessage } from '@/lib/utils';

const LIMIT_LABELS: Record<string, string> = {
  maxUsers: 'Usuarios',
  maxWarehouses: 'Bodegas',
  maxMonthlyOrders: 'Pedidos / mes',
};

export default function BillingSettingsPage() {
  const { company, user } = useCurrentUser();
  const canViewBilling = user?.role === 'OWNER';
  const plan = company?.plan ?? null;
  const invoicesQuery = useTenantInvoices({ limit: 50 }, canViewBilling);
  const invoices = invoicesQuery.data?.data ?? [];
  const subscriptionQuery = useTenantSubscription(canViewBilling);
  const subscription = subscriptionQuery.data?.data ?? null;
  const updateSubscription = useUpdateTenantSubscription();

  if (!canViewBilling) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Facturación</h1>
          <p className="text-muted-foreground">Plan y límites de tu suscripción</p>
        </div>
        <Card>
          <CardContent className="py-8 text-sm text-slate-600">
            Solo el propietario del espacio de trabajo puede consultar la facturación.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Facturación</h1>
        <p className="text-muted-foreground">Plan y límites de tu suscripción</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted dark:bg-slate-800">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>{plan ? plan.name : 'Sin plan asignado'}</CardTitle>
                  <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                    <span>{company?.name ?? 'Espacio de trabajo'}</span>
                    {company?.status ? <CompanyStatusBadge status={company.status} /> : null}
                  </div>
                </div>
              </div>
              {plan && (
                <Badge variant="outline" className="font-mono">
                  {plan.code}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Precio mensual</p>
                <p className="text-lg font-semibold text-slate-900">
                  {plan ? formatCurrency(plan.priceMonthly, plan.currency) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Fin de prueba</p>
                <p className="text-sm font-medium text-slate-900">
                  {company?.trialEndsAt ? formatDateTime(company.trialEndsAt) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Estado</p>
                <p className="text-sm font-medium text-slate-900">
                  {company?.status ?? '—'}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-slate-900">Límites del plan</p>
              {plan?.limits && Object.keys(plan.limits).length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  {Object.entries(plan.limits).map(([key, value]) => (
                    <div key={key} className="rounded-lg border border-slate-200 px-3 py-2">
                      <p className="text-xs text-slate-500">{LIMIT_LABELS[key] ?? key}</p>
                      <p className="text-sm font-semibold text-slate-900">
                        {value === null ? 'Sin límite' : value}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Este plan no define límites.</p>
              )}
            </div>

            {subscription && (
              <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900">Suscripción</p>
                    <p className="text-xs text-slate-500">
                      Periodo actual: {formatDate(subscription.currentPeriodStart)} —{' '}
                      {formatDate(subscription.currentPeriodEnd)}
                    </p>
                  </div>
                  <SubscriptionStatusBadge status={subscription.status} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {subscription.cancelAtPeriodEnd
                      ? 'La renovación está cancelada; el acceso se mantiene hasta el fin del periodo.'
                      : `Próxima renovación: ${formatDate(subscription.currentPeriodEnd)}`}
                  </span>
                  {subscription.lastPaymentAt && (
                    <span>Último pago: {formatDateTime(subscription.lastPaymentAt)}</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={updateSubscription.isPending || subscription.status === 'CANCELED'}
                  onClick={() =>
                    updateSubscription.mutate({
                      cancelAtPeriodEnd: !subscription.cancelAtPeriodEnd,
                    })
                  }
                >
                  {updateSubscription.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {subscription.cancelAtPeriodEnd
                    ? 'Reactivar renovación'
                    : 'Cancelar al final del periodo'}
                </Button>
              </div>
            )}

            {company?.status === 'SUSPENDED' && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                El espacio de trabajo está suspendido. Contacta a soporte para reactivarlo.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-5 w-5" />
              Cambiar de plan
            </CardTitle>
            <CardDescription>
              La asignación de planes la realiza el equipo de plataforma. Solicita una
              actualización y revisaremos el uso de tu workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild className="w-full">
              <a href="mailto:ventas@unyxsolutions.com?subject=Actualizaci%C3%B3n%20de%20plan">
                <Mail className="mr-2 h-4 w-4" />
                Contactar a ventas
              </a>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/operations/settings/company">Ver configuración del espacio</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5" />
            Facturas de suscripción
          </CardTitle>
          <CardDescription>
            Facturas emitidas por el equipo de plataforma para este espacio de trabajo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invoicesQuery.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando facturas...
            </div>
          ) : invoicesQuery.isError ? (
            <p className="py-6 text-sm text-rose-600">
              {getApiErrorMessage(
                invoicesQuery.error,
                'No se pudieron cargar las facturas'
              )}
            </p>
          ) : invoices.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">Aún no hay facturas emitidas.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Número</TableHead>
                  <TableHead>Periodo</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Vencimiento / pago</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="font-mono text-xs">{invoice.number}</TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {formatDate(invoice.periodStart)} — {formatDate(invoice.periodEnd)}
                    </TableCell>
                    <TableCell className="text-sm font-medium">
                      {formatCurrency(invoice.total, invoice.currency)}
                    </TableCell>
                    <TableCell>
                      <InvoiceStatusBadge status={invoice.status} />
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {invoice.paidAt
                        ? `Pagada ${formatDateTime(invoice.paidAt)}`
                        : invoice.dueAt
                          ? `Vence ${formatDateTime(invoice.dueAt)}`
                          : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
