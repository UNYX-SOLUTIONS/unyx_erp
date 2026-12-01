'use client';

import Link from 'next/link';
import { CreditCard, Mail, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import { CompanyStatusBadge } from '@/features/platform/components/PlatformBadges';
import { formatCurrency, formatDateTime } from '@/lib/formatters';

const LIMIT_LABELS: Record<string, string> = {
  maxUsers: 'Usuarios',
  maxWarehouses: 'Bodegas',
  maxMonthlyOrders: 'Pedidos / mes',
};

export default function BillingSettingsPage() {
  const { company } = useCurrentUser();
  const plan = company?.plan ?? null;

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
    </div>
  );
}
