'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, ScrollText, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePlatformAudit } from '@/features/platform/hooks/usePlatform';
import { formatDateTime, formatNumber } from '@/lib/formatters';
import { getApiErrorMessage } from '@/lib/utils';

const PAGE_SIZE = 20;

export default function PlatformAuditPage() {
  const [companyId, setCompanyId] = useState('');
  const [action, setAction] = useState('');
  const [appliedCompanyId, setAppliedCompanyId] = useState('');
  const [appliedAction, setAppliedAction] = useState('');
  const [page, setPage] = useState(1);

  const auditQuery = usePlatformAudit({
    companyId: appliedCompanyId.trim() || undefined,
    action: appliedAction.trim() || undefined,
    page,
    limit: PAGE_SIZE,
  });
  const logs = auditQuery.data?.data ?? [];
  const meta = auditQuery.data?.meta;

  const applyFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedCompanyId(companyId);
    setAppliedAction(action);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Auditoría</h1>
        <p className="text-sm text-slate-500">
          Acciones administrativas realizadas desde la consola de plataforma.
        </p>
      </div>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ScrollText className="h-5 w-5" />
              Registro de plataforma
            </CardTitle>
            <CardDescription>
              {meta ? `${formatNumber(meta.total)} eventos registrados` : 'Cargando eventos...'}
            </CardDescription>
          </div>
          <form onSubmit={applyFilters} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Input
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              placeholder="ID de empresa"
              className="w-full sm:w-48"
            />
            <Input
              value={action}
              onChange={(event) => setAction(event.target.value)}
              placeholder="Acción (ej. impersonation)"
              className="w-full sm:w-56"
            />
            <Button type="submit" variant="outline">
              <Search className="mr-2 h-4 w-4" />
              Filtrar
            </Button>
          </form>
        </CardHeader>
        <CardContent>
          {auditQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando eventos...
            </div>
          ) : auditQuery.isError ? (
            <p className="py-8 text-sm text-rose-600">
              {getApiErrorMessage(auditQuery.error, 'No se pudo cargar la auditoría')}
            </p>
          ) : logs.length === 0 ? (
            <p className="py-8 text-sm text-slate-500">No hay eventos para este filtro.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Acción</TableHead>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Metadata</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </TableCell>
                    <TableCell>
                      {log.actor ? (
                        <div>
                          <p className="text-sm font-medium">
                            {log.actor.firstName} {log.actor.lastName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {log.actor.email} · {log.actor.level}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No disponible</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-xs">{log.action}</p>
                      <p className="text-[11px] text-slate-500">
                        {log.entity}
                        {log.entityId ? ` · ${log.entityId}` : ''}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-500">
                      {log.targetCompanyId ?? '—'}
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <p className="truncate font-mono text-[11px] text-slate-500" title={JSON.stringify(log.metadata)}>
                        {log.metadata ? JSON.stringify(log.metadata) : '—'}
                      </p>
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
