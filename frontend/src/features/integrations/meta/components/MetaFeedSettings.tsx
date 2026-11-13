'use client';

import { useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDateTime } from '@/lib/formatters';
import {
  useDownloadMetaFeed,
  useMetaFeedStatus,
  useRegenerateMetaFeed,
  useRotateMetaFeedCredentials,
} from '../hooks';
import type { MetaFeedStatusValue } from '../types';

const STATUS_LABEL: Record<MetaFeedStatusValue, string> = {
  active: 'Activo',
  generating: 'Generando',
  error: 'Error',
};

const STATUS_VARIANT: Record<
  MetaFeedStatusValue,
  'success' | 'warning' | 'destructive'
> = {
  active: 'success',
  generating: 'warning',
  error: 'destructive',
};

async function copyText(value: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copiado`);
  } catch {
    toast.error(`No se pudo copiar ${label.toLowerCase()}`);
  }
}

export function MetaFeedSettings() {
  const { user } = useCurrentUser();
  const canManage =
    user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.isSuperAdmin;
  const statusQuery = useMetaFeedStatus(canManage);
  const regenerate = useRegenerateMetaFeed();
  const rotateCredentials = useRotateMetaFeedCredentials();
  const download = useDownloadMetaFeed();
  const [showPassword, setShowPassword] = useState(false);
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);

  if (!canManage) {
    return (
      <div className="mx-auto max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5" />
              Acceso restringido
            </CardTitle>
            <CardDescription>
              Solo propietarios y administradores pueden configurar el feed de
              Meta Commerce.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (statusQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando configuración del feed...
      </div>
    );
  }

  if (statusQuery.isError || !statusQuery.data) {
    return (
      <div className="mx-auto max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Feed de Meta no disponible</CardTitle>
            <CardDescription>
              No se pudo consultar la configuración. Revisa los logs del backend
              y que la migración `meta_catalog_feed` esté aplicada.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const status = statusQuery.data;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Meta Commerce</h1>
        <p className="text-sm text-muted-foreground">
          Sincronización automática del catálogo mediante CSV. Meta descarga
          este archivo periódicamente desde la URL protegida.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Link2 className="h-5 w-5" />
              Conexión con Meta
            </CardTitle>
            <CardDescription>
              Usa estos datos en Meta Commerce Manager → Catálogos → Fuente de
              datos → URL programada.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="meta-feed-url">URL del catálogo</Label>
              <div className="flex gap-2">
                <Input
                  id="meta-feed-url"
                  readOnly
                  value={status.feedUrl}
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Copiar URL"
                  onClick={() => void copyText(status.feedUrl, 'URL')}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="meta-feed-username">Usuario</Label>
                <div className="flex gap-2">
                  <Input
                    id="meta-feed-username"
                    readOnly
                    value={status.username}
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Copiar usuario"
                    onClick={() =>
                      void copyText(status.username, 'Usuario')
                    }
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="meta-feed-password">Contraseña</Label>
                <div className="flex gap-2">
                  <Input
                    id="meta-feed-password"
                    readOnly
                    type={showPassword ? 'text' : 'password'}
                    value={status.password}
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Copiar contraseña"
                    onClick={() =>
                      void copyText(status.password, 'Contraseña')
                    }
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              La contraseña solo se muestra a administradores y no se registra
              en logs. Si la regeneras, Meta dejará de descargar el catálogo
              hasta que actualices las credenciales allí.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Estado del catálogo</CardTitle>
            <CardDescription>
              El CSV se regenera automáticamente cuando cambia el catálogo o
              cuando vence el caché de {Math.round(status.cacheTtlSeconds / 60)}{' '}
              minutos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={STATUS_VARIANT[status.status]}>
                {STATUS_LABEL[status.status]}
              </Badge>
              {status.stale && <Badge variant="warning">Desactualizado</Badge>}
              <span className="text-xs text-muted-foreground">
                {status.rows} variantes · {status.skipped} omitidas
              </span>
            </div>

            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Última generación</dt>
                <dd className="text-right font-medium">
                  {status.lastGeneratedAt
                    ? formatDateTime(status.lastGeneratedAt)
                    : 'Nunca'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Última descarga</dt>
                <dd className="text-right font-medium">
                  {status.lastDownloadedAt
                    ? formatDateTime(status.lastDownloadedAt)
                    : 'Nunca'}
                </dd>
              </div>
            </dl>

            {status.lastError && (
              <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                <p className="font-semibold">Último error</p>
                <p className="mt-1 break-words">{status.lastError}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => regenerate.mutate()}
                disabled={regenerate.isPending || status.status === 'generating'}
              >
                {regenerate.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Actualizar CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => download.mutate()}
                disabled={download.isPending}
              >
                {download.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                Descargar CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmRotateOpen(true)}
              >
                <KeyRound className="mr-2 h-4 w-4" />
                Regenerar contraseña
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cómo conectar Meta Commerce</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            1. Abre Meta Commerce Manager → Catálogos → Fuente de datos →
            Añadir fuente de datos → URL programada.
          </p>
          <p>
            2. Pega la URL del catálogo y configura el usuario y la contraseña
            que aparecen arriba.
          </p>
          <p>
            3. Elige la frecuencia de actualización permitida por tu cuenta. Meta
            descargará el CSV y procesará los cambios automáticamente.
          </p>
        </CardContent>
      </Card>

      <Dialog open={confirmRotateOpen} onOpenChange={setConfirmRotateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Regenerar contraseña del feed</DialogTitle>
            <DialogDescription>
              ¿Estás seguro? La contraseña actual dejará de funcionar
              inmediatamente y Meta no podrá descargar el catálogo hasta que
              actualices las credenciales en Commerce Manager.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmRotateOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() =>
                rotateCredentials.mutate(undefined, {
                  onSuccess: () => setConfirmRotateOpen(false),
                })
              }
              disabled={rotateCredentials.isPending}
            >
              {rotateCredentials.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="mr-2 h-4 w-4" />
              )}
              Regenerar contraseña
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
