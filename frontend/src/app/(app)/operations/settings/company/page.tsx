'use client';

import Link from 'next/link';
import { Building2, Warehouse } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import { BranchesSection } from '@/features/organization/components/BranchesSection';
import { LicenseSection } from '@/features/organization/components/LicenseSection';

export default function CompanySettingsPage() {
  const { company } = useCurrentUser();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Empresa</h1>
        <p className="text-muted-foreground">Configuración de tu empresa y sus ramas/sucursales</p>
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted dark:bg-slate-800">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>{company?.name ?? 'Sin empresa'}</CardTitle>
                <CardDescription>
                  Moneda: {company?.currency ?? '—'} · Zona horaria: {company?.timezone ?? '—'}
                </CardDescription>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/operations/settings/warehouses">
                <Warehouse className="h-4 w-4" />
                Gestionar bodegas
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Administra debajo las ramas/sucursales asociadas a esta empresa.
          </p>
        </CardContent>
      </Card>
      <LicenseSection />
      <BranchesSection />
    </div>
  );
}
