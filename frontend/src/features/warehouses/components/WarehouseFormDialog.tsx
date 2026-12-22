'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import {
  useCreateWarehouse,
  useUpdateWarehouse,
  useWarehouseOptions,
} from '../hooks/useWarehouses';
import type { Warehouse, WarehouseStatus } from '../types/warehouse-types';

interface WarehouseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouse?: Warehouse | null;
}

export function WarehouseFormDialog({
  open,
  onOpenChange,
  warehouse,
}: WarehouseFormDialogProps) {
  const isEditing = Boolean(warehouse);
  const optionsQuery = useWarehouseOptions(open);
  const createMutation = useCreateWarehouse();
  const updateMutation = useUpdateWarehouse();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [branchId, setBranchId] = useState('');
  const [responsibleUserId, setResponsibleUserId] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [capacityM2, setCapacityM2] = useState('0');
  const [occupiedM2, setOccupiedM2] = useState('0');
  const [zonesCount, setZonesCount] = useState('0');
  const [status, setStatus] = useState<WarehouseStatus>('ACTIVE');
  const [description, setDescription] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (warehouse) {
      setCode(warehouse.code);
      setName(warehouse.name);
      setBranchId(warehouse.branchId);
      setResponsibleUserId(warehouse.responsibleUserId ?? '');
      setCity(warehouse.city ?? '');
      setAddress(warehouse.address ?? '');
      setPhone(warehouse.phone ?? '');
      setEmail(warehouse.email ?? '');
      setCapacityM2(String(warehouse.capacityM2));
      setOccupiedM2(String(warehouse.occupiedM2));
      setZonesCount(String(warehouse.zonesCount));
      setStatus(warehouse.status);
      setDescription(warehouse.description ?? '');
      setIsDefault(warehouse.isDefault);
    } else {
      setCode('');
      setName('');
      setBranchId(optionsQuery.data?.data.branches[0]?.id ?? '');
      setResponsibleUserId('');
      setCity('');
      setAddress('');
      setPhone('');
      setEmail('');
      setCapacityM2('0');
      setOccupiedM2('0');
      setZonesCount('0');
      setStatus('ACTIVE');
      setDescription('');
      setIsDefault(false);
    }
  }, [open, warehouse, optionsQuery.data?.data.branches]);

  const branches = optionsQuery.data?.data.branches ?? [];
  const users = optionsQuery.data?.data.users ?? [];
  const isPending = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      ...(branchId ? { branchId } : {}),
      responsibleUserId: responsibleUserId || null,
      city: city.trim() || null,
      address: address.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      capacityM2: Number(capacityM2) || 0,
      occupiedM2: Number(occupiedM2) || 0,
      zonesCount: Math.max(0, Math.trunc(Number(zonesCount) || 0)),
      status,
      description: description.trim() || null,
      isDefault,
    };

    try {
      if (warehouse) {
        await updateMutation.mutateAsync({ id: warehouse.id, input: payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      onOpenChange(false);
    } catch {
      // El toast de error ya se muestra en el onError de la mutación.
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
            <DialogTitle>{isEditing ? 'Editar bodega' : 'Nueva bodega'}</DialogTitle>
            <DialogDescription>
              Configura la bodega, su capacidad en m² y usuario responsable.
            </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="wh-code">Código *</Label>
              <Input
                id="wh-code"
                placeholder="BOD-01"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wh-name">Nombre de bodega *</Label>
              <Input
                id="wh-name"
                placeholder="Sede Central — Bodega 1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wh-branch">Sucursal</Label>
              <select
                id="wh-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-gray-300 bg-white px-3 py-1 text-sm text-gray-900 shadow-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {branches.length === 0 && <option value="">Sede Central (automática)</option>}
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wh-responsible">Responsable</Label>
              <select
                id="wh-responsible"
                value={responsibleUserId}
                onChange={(e) => setResponsibleUserId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-gray-300 bg-white px-3 py-1 text-sm text-gray-900 shadow-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Sin asignar</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.firstName} {u.lastName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="wh-city">Ciudad</Label>
              <Input
                id="wh-city"
                placeholder="Quito"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wh-address">Dirección</Label>
              <Input
                id="wh-address"
                placeholder="Sector Industrial Sur, Nave A"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="wh-capacity">Capacidad (m²)</Label>
              <Input
                id="wh-capacity"
                type="number"
                min="0"
                step="0.01"
                value={capacityM2}
                onChange={(e) => setCapacityM2(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-occupied">Ocupado (m²)</Label>
              <Input
                id="wh-occupied"
                type="number"
                min="0"
                step="0.01"
                value={occupiedM2}
                onChange={(e) => setOccupiedM2(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-zones">Zonas / Racks</Label>
              <Input
                id="wh-zones"
                type="number"
                min="0"
                step="1"
                value={zonesCount}
                onChange={(e) => setZonesCount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-status">Estado</Label>
              <select
                id="wh-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as WarehouseStatus)}
                className="flex h-9 w-full rounded-md border border-gray-300 bg-white px-3 py-1 text-sm text-gray-900 shadow-sm focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="ACTIVE">Activa</option>
                <option value="MAINTENANCE">Mantenimiento</option>
                <option value="INACTIVE">Inactiva</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wh-phone">Teléfono</Label>
              <Input
                id="wh-phone"
                placeholder="+593 99 000 0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-email">Correo de contacto</Label>
              <Input
                id="wh-email"
                type="email"
                placeholder="bodega@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wh-description">Notas / descripción</Label>
            <Textarea
              id="wh-description"
              rows={2}
              placeholder="Observaciones operativas de la bodega..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            Marcar como bodega principal por defecto
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear bodega'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
