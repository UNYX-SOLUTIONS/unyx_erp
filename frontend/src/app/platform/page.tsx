'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Building2, ChevronLeft, ChevronRight, Loader2, Play, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
  usePlatformCompanies,
  useRunBilling,
} from '@/features/platform/hooks/usePlatform';
import { formatDate, formatNumber } from '@/lib/formatters';
import { getApiErrorMessage } from '@/lib/utils';

const PAGE_SIZE = 20;

export default function PlatformCompaniesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | CompanyStatus>('ALL');
  const [page, setPage] = useState(1);
  const { platformAdmin } = useCurrentUser();
  const runBilling = useRunBilling();
  const canRunBilling =
    platformAdmin?.level === 'OWNER' ||
    platformAdmin?.level === 'ADMIN' ||
    platformAdmin?.level === 'BILLING';

  const companiesQuery = usePlatformCompanies({
    search: search.trim() || undefined,
    status: status === 'ALL' ? undefined : status,
    page,
    limit: PAGE_SIZE,
  });

  const companies = companiesQuery.data?.data ?? [];
  const meta = companiesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Empresas</h1>
          <p className="text-sm text-slate-500">
            Workspaces creados en la plataforma, su estado, plan y uso de asientos.
          </p>
        </div>
        {canRunBilling && (
          <Button
            variant="outline"
            disabled={runBilling.isPending}
            onClick={() => runBilling.mutate()}
          >
            {runBilling.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Play className="mr-2 h-4 w-4" />
            )}
            Ejecutar facturación
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5" />
              Directorio de empresas
            </CardTitle>
            <CardDescription>
              {meta ? `${formatNumber(meta.total)} empresas registradas` : 'Cargando empresas...'}
            </CardDescription>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Buscar nombre, email, RUC..."
                className="w-full pl-8 sm:w-64"
              />
            </div>
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value as 'ALL' | CompanyStatus);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos los estados</SelectItem>
                <SelectItem value="TRIAL">Prueba</SelectItem>
                <SelectItem value="ACTIVE">Activa</SelectItem>
                <SelectItem value="SUSPENDED">Suspendida</SelectItem>
                <SelectItem value="CANCELLED">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {companiesQuery.isLoading ? (
            <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando empresas...
            </div>
          ) : companiesQuery.isError ? (
            <p className="py-10 text-sm text-rose-600">
              {getApiErrorMessage(companiesQuery.error, 'No se pudieron cargar las empresas')}
            </p>
          ) : companies.length === 0 ? (
            <p className="py-10 text-sm text-slate-500">No hay empresas para este filtro.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Miembros</TableHead>
                  <TableHead>Alta</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{company.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {company.slug}
                          {company.email ? ` · ${company.email}` : ''}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <CompanyStatusBadge status={company.status} />
                    </TableCell>
                    <TableCell>
                      {company.plan ? (
                        <div>
                          <p className="text-sm font-medium">{company.plan.name}</p>
                          <p className="text-xs text-slate-500">{company.plan.code}</p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Sin plan</span>
                      )}
                    </TableCell>
                    <TableCell>{formatNumber(company.activeMembers)}</TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {formatDate(company.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/platform/companies/${company.id}`}>Ver detalle</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-4">
              <p className="text-xs text-slate-500">
                Página {meta.page} de {meta.totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!meta.hasPrevPage}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Anterior
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!meta.hasNextPage}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Siguiente
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
