'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { usePermission } from '@/hooks/usePermission';

interface RoutePermissionRule {
  prefix: string;
  permission: string;
  label: string;
}

const ROUTE_PERMISSION_RULES: RoutePermissionRule[] = [
  { prefix: '/operations/orders', permission: 'orders.view', label: 'Pedidos' },
  { prefix: '/operations/warehouse', permission: 'warehouses.view', label: 'Bodegas' },
  { prefix: '/operations/logistics', permission: 'logistics.view', label: 'Logística' },
];

export function ModulePermissionGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { can } = usePermission();

  const matchedRule = ROUTE_PERMISSION_RULES.find(
    (rule) => pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)
  );

  if (matchedRule && !can(matchedRule.permission)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <CardTitle className="text-lg">Sin acceso a este módulo</CardTitle>
            <CardDescription>
              Tu rol actual no tiene permisos para acceder al módulo de{' '}
              <span className="font-medium text-foreground">{matchedRule.label}</span>. Solicita
              acceso al administrador de tu empresa.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/operations/dashboard">Volver al inicio</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
