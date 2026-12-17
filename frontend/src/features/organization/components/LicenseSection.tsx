'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Loader2, Save } from 'lucide-react';
import { getApiErrorMessage } from '@/lib/utils';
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
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import {
  useCreateLicense,
  useCurrentLicense,
  useUpdateLicense,
} from '../hooks/useOrganization';
import type { LicenseStatus } from '../types/organization-types';

const STATUS_LABEL: Record<LicenseStatus, string> = {
  TRIAL: 'Prueba',
  ACTIVE: 'Activa',
  EXPIRED: 'Expirada',
  SUSPENDED: 'Suspendida',
  REVOKED: 'Revocada',
};

const STATUS_VARIANT: Record<LicenseStatus, 'default' | 'success' | 'secondary' | 'destructive'> = {
  TRIAL: 'default',
  ACTIVE: 'success',
  EXPIRED: 'destructive',
  SUSPENDED: 'secondary',
  REVOKED: 'destructive',
};

function toDateInputValue(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return '';
  }
  return isoDate.slice(0, 10);
}

export function LicenseSection() {
  const { user } = useCurrentUser();
  const licenseQuery = useCurrentLicense();
  const createLicense = useCreateLicense();
  const updateLicense = useUpdateLicense();

  const license = licenseQuery.data ?? null;
  const canManage =
    user?.role === 'SYSTEM' || user?.role === 'OWNER' || user?.isSuperAdmin;

  const [licenseKey, setLicenseKey] = useState('');
  const [status, setStatus] = useState<LicenseStatus>('ACTIVE');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (license) {
      setLicenseKey(license.licenseKey);
      setStatus(license.status);
      setExpiresAt(toDateInputValue(license.expiresAt));
      setNotes(license.notes ?? '');
    } else {
      setLicenseKey('');
      setStatus('ACTIVE');
      setExpiresAt('');
      setNotes('');
    }
  }, [license]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = {
      ...(licenseKey.trim() ? { licenseKey: licenseKey.trim().toUpperCase() } : {}),
      status,
      expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59.000Z`).toISOString() : null,
      notes: notes.trim() || null,
    };

    if (license) {
      updateLicense.mutate({ id: license.id, input: payload });
      return;
    }

    createLicense.mutate(payload);
  };

  const isSubmitting = createLicense.isPending || updateLicense.isPending;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-blue-600" />
            <div>
              <CardTitle className="text-lg">Licencia de uso del ERP</CardTitle>
              <CardDescription>
                Licencia asignada al propietario (owner) de la empresa.
              </CardDescription>
            </div>
          </div>
          {license && (
            <Badge variant={STATUS_VARIANT[license.effectiveStatus]}>
              {STATUS_LABEL[license.effectiveStatus]}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {licenseQuery.isLoading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando licencia...
          </div>
        ) : licenseQuery.isError ? (
          <p className="text-sm text-rose-600">
            {getApiErrorMessage(licenseQuery.error, 'No se pudo consultar la licencia')}
          </p>
        ) : (
          <>
            {license ? (
              <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground">Clave de licencia</p>
                  <p className="font-mono font-semibold">{license.licenseKey}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Owner titular</p>
                  <p className="font-medium">
                    {license.owner.firstName} {license.owner.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground">{license.owner.email}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Inicio</p>
                  <p>{new Date(license.startsAt).toLocaleDateString('es-EC')}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Vencimiento</p>
                  <p>
                    {license.expiresAt
                      ? new Date(license.expiresAt).toLocaleDateString('es-EC')
                      : 'Sin vencimiento'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta empresa aún no tiene una licencia registrada.
              </p>
            )}

            {canManage && (
              <form onSubmit={handleSubmit} className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="license-key">Clave (opcional si se autogenera)</Label>
                  <Input
                    id="license-key"
                    placeholder="UNYX-XXXX-XXXX-XXXX"
                    value={licenseKey}
                    onChange={(event) => setLicenseKey(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Estado</Label>
                  <Select value={status} onValueChange={(value) => setStatus(value as LicenseStatus)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRIAL">Prueba</SelectItem>
                      <SelectItem value="ACTIVE">Activa</SelectItem>
                      <SelectItem value="EXPIRED">Expirada</SelectItem>
                      <SelectItem value="SUSPENDED">Suspendida</SelectItem>
                      <SelectItem value="REVOKED">Revocada</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="license-expires">Vencimiento</Label>
                  <Input
                    id="license-expires"
                    type="date"
                    value={expiresAt}
                    onChange={(event) => setExpiresAt(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="license-notes">Notas (opcional)</Label>
                  <Input
                    id="license-notes"
                    placeholder="Licencia anual ERP"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {license ? 'Actualizar licencia' : 'Asignar licencia al owner'}
                  </Button>
                </div>
              </form>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
