'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { 
  ChevronDown, 
  ChevronUp, 
  ImageIcon, 
  Loader2, 
  MoreVertical, 
  Trash2,
  Upload,
  ShieldCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/formatters';
import { useUploadVariantImage } from '../../../hooks/useUploadVariantImage';
import { useWarranties } from '../../../../warranties/hooks/useWarranties';
import { warrantyLabel } from '../../../../warranties/lib/warranty-label';
import { compressImage } from '../../../lib/compress-image';
import { ColorInput } from '../ColorInput';
import { CurrencyInput } from '../CurrencyInput';
import { FormField, detailInputClassName } from '../FormField';
import { KommoTemplateField } from './KommoTemplateField';
import { MetaMappingField } from './MetaMappingField';
import { ContificoMappingField } from './ContificoMappingField';
import type { VariantsFormValues } from '../../../schemas/product-schema';
import type { KommoTemplateDto } from '../../../types/product.types';

function SpecField({
  label,
  htmlFor,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <label
        htmlFor={htmlFor}
        className="block text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

interface VariantCardProps {
  productId: string;
  form: UseFormReturn<VariantsFormValues>;
  index: number;
  isBusy?: boolean;
  initialTemplate?: KommoTemplateDto | null;
  initialMetaRetailerId?: string | null;
  initialMetaMappingLocked?: boolean;
  initialContificoId?: string | null;
  initialContificoSku?: string | null;
  initialContificoMappingLocked?: boolean;
  isFocused?: boolean;
  defaultOpen?: boolean;
  onDuplicate: (index: number) => void;
  onRemove: (index: number) => void;
  onToggleActive: (index: number) => void;
  onPermanentDelete?: (index: number) => void;
  isPermanentDeleting?: boolean;
}

export function VariantCard({
  productId,
  form,
  index,
  isBusy = false,
  initialTemplate,
  initialMetaRetailerId = null,
  initialMetaMappingLocked = false,
  initialContificoId = null,
  initialContificoSku = null,
  initialContificoMappingLocked = false,
  isFocused = false,
  defaultOpen,
  onDuplicate,
  onRemove,
  onToggleActive,
  onPermanentDelete,
  isPermanentDeleting = false,
}: VariantCardProps) {
  const { register, control, watch, setValue, formState } = form;
  const variant = watch(`variants.${index}`);
  const errors = formState.errors.variants?.[index];
  const variantNumber = String(index + 1).padStart(2, '0');
  const [confirmPermanentOpen, setConfirmPermanentOpen] = useState(false);
  const hasExternalMappings = Boolean(
    initialContificoId || initialContificoSku || initialMetaRetailerId
  );
  const subtotal = Number(variant?.price ?? 0) || 0;
  const ivaPercent = Number(variant?.ivaPercent ?? 15) || 0;
  const ivaAmount = Math.round(subtotal * ivaPercent * 100) / 10000;
  const total = Math.round((subtotal + ivaAmount) * 10000) / 10000;
  const [confirmInactivateOpen, setConfirmInactivateOpen] = useState(false);

  const requestToggleActive = () => {
    if (variant?.isActive) {
      setConfirmInactivateOpen(true);
      return;
    }
    onToggleActive(index);
  };

  const cardRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadImage = useUploadVariantImage();
  const warrantiesQuery = useWarranties('all');

  // Estado local para manejar el acordeón (abierto/cerrado)
  const [isOpen, setIsOpen] = useState(defaultOpen ?? (index === 0 || isFocused));
  const isAnnulledVariant = variant?.estadoId === 3;
  const isInactiveVariant = variant?.isActive === false && !isAnnulledVariant;

  useEffect(() => {
    if (!isFocused) return;
    
    setIsOpen(true); // Abrir si está enfocado
    
    const timer = window.setTimeout(() => {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [isFocused]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;

    try {
      const optimized = await compressImage(file);
      const response = await uploadImage.mutateAsync(optimized);
      setValue(`variants.${index}.imageUrl`, response.data.url, { shouldDirty: true });
    } catch {
      // El toast de error lo maneja el hook.
    }
  };

  return (
    <div
      ref={cardRef}
      className={cn(
        'rounded-xl border transition-all duration-200',
        isOpen 
          ? 'border-blue-300 bg-white shadow-sm dark:border-blue-700 dark:bg-slate-900' 
          : 'border-gray-200 bg-gray-50/50 hover:bg-gray-50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-800/50',
        isAnnulledVariant
          ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/10'
          : isInactiveVariant &&
              'border-slate-300 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900/60',
        isFocused && 'ring-2 ring-blue-500/30 border-blue-400 dark:border-blue-600'
      )}
    >
      {/* HEADER COLAPSABLE */}
      <div
        className="flex cursor-pointer items-center justify-between px-4 py-3"
        onClick={() => setIsOpen((open) => !open)}
      >
        <div className="flex flex-1 items-center gap-4">
          {/* Icono chevron */}
          {isOpen ? (
            <ChevronUp className="h-5 w-5 text-gray-400" />
          ) : (
            <ChevronDown className="h-5 w-5 text-gray-400" />
          )}

          {/* Nombre */}
          <span className="text-sm font-semibold text-gray-900 dark:text-slate-100 min-w-[180px] truncate">
            {variant?.name || `Variante ${variantNumber}`}
          </span>

          {/* SKU */}
          <span className="rounded bg-gray-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-gray-600 dark:text-slate-400 hidden sm:inline-block">
            {variant?.sku || 'Sin SKU'}
          </span>

          {/* Precio */}
          <span className="flex flex-col items-end leading-tight">
            <span className="text-sm font-bold text-gray-900 dark:text-slate-100">
              {formatCurrency(subtotal, 'USD', 4)}
              <span className="ml-1 text-[10px] font-medium text-gray-400">
                sin IVA
              </span>
            </span>
            <span className="text-[11px] font-medium text-gray-500 dark:text-slate-400">
              c/IVA {formatCurrency(total, 'USD', 4)}
            </span>
          </span>

          {/* Estado */}
          <div className="ml-auto flex items-center gap-2">
            <span className={cn(
              "flex items-center gap-1.5 text-xs font-medium",
              variant?.estadoId === 3
                ? 'text-rose-600 dark:text-rose-400'
                : variant?.isActive
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-gray-500 dark:text-slate-400'
            )}>
              <span className={cn(
                "h-2 w-2 rounded-full",
                variant?.estadoId === 3
                  ? 'bg-rose-500'
                  : variant?.isActive
                    ? 'bg-green-500'
                    : 'bg-gray-300 dark:bg-slate-600'
              )} />
              {variant?.estadoId === 3
                ? 'Anulada'
                : variant?.isActive
                  ? 'Activa'
                  : 'Inactiva'}
            </span>
            <Switch
              checked={Boolean(variant?.isActive)}
              onCheckedChange={(value) => {
                if (!value) {
                  setConfirmInactivateOpen(true);
                  return;
                }
                onToggleActive(index);
              }}
              disabled={isBusy}
              aria-label="Activar o inactivar variante"
            />
          </div>
        </div>

        {/* Menú de acciones */}
        <div
          className="ml-4 pl-4 border-l border-gray-200 dark:border-slate-700"
          onClick={(event) => event.stopPropagation()}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-gray-500"
                onClick={(e) => e.stopPropagation()} // Evitar que se cierre/abra el acordeón al hacer clic aquí
                disabled={isBusy}
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onDuplicate(index)}>Duplicar</DropdownMenuItem>
              <DropdownMenuItem onClick={requestToggleActive}>
                {variant?.isActive ? 'Marcar inactiva' : 'Marcar activa'}
              </DropdownMenuItem>
              {variant?.estadoId !== 3 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onRemove(index)}
                    className="text-red-600 focus:text-red-600"
                  >
                    Anular
                  </DropdownMenuItem>
                </>
              ) : null}
              {isAnnulledVariant && variant?.id && onPermanentDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={hasExternalMappings || isPermanentDeleting}
                    title={
                      hasExternalMappings
                        ? 'Quita los mapeos de Contifico/Meta antes de eliminar'
                        : undefined
                    }
                    onClick={() => setConfirmPermanentOpen(true)}
                    className="text-red-600 focus:text-red-600"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Eliminar permanentemente
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Dialog
        open={confirmInactivateOpen}
        onOpenChange={setConfirmInactivateOpen}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Inactivar variante</DialogTitle>
            <DialogDescription>
              ¿Seguro que quieres inactivar esta variante? Solo se desactivará
              esta variante; las demás no se modifican.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmInactivateOpen(false)}
              className="border-gray-300 text-gray-700 dark:text-slate-300"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                setConfirmInactivateOpen(false);
                onToggleActive(index);
              }}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Inactivar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmPermanentOpen}
        onOpenChange={setConfirmPermanentOpen}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar variante permanentemente</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de eliminar permanentemente esta variante? Se
              borrará de la base de datos de Altosa y no se puede deshacer.
              Solo es posible porque no está mapeada a Contifico ni Meta.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmPermanentOpen(false)}
              className="border-gray-300 text-gray-700 dark:text-slate-300"
            >
              Cancelar
            </Button>
            <Button
              disabled={isPermanentDeleting}
              onClick={() => {
                setConfirmPermanentOpen(false);
                onPermanentDelete?.(index);
              }}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Eliminar permanentemente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CONTENIDO EXPANDIDO */}
      {isOpen && (
        <div className="border-t border-gray-100 dark:border-slate-800 px-6 py-5">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            
            {/* Fila 1: Nombre y SKU (Ocultos en el form si ya están en el header, pero editables aquí) */}
            <FormField label="NOMBRE COMPLETO DE LA VARIANTE" required htmlFor={`variant-${index}-name`} error={errors?.name?.message}>
              <input
                id={`variant-${index}-name`}
                className={detailInputClassName}
                placeholder="Ej: Silla Sandy Gris"
                {...register(`variants.${index}.name`)}
              />
            </FormField>

            <FormField label="SKU DE VARIANTE" required htmlFor={`variant-${index}-sku`} error={errors?.sku?.message}>
              <input
                id={`variant-${index}-sku`}
                className={detailInputClassName}
                placeholder="Ej: ALT-P-1042"
                {...register(`variants.${index}.sku`)}
              />
            </FormField>

            {/* Fila 2: Color y Precio */}
            <FormField label="COLOR / ACABADO" error={errors?.colorLabel?.message}>
              <Controller
                control={control}
                name={`variants.${index}.colorLabel`}
                render={({ field }) => (
                  <ColorInput
                    color={variant?.color ?? '#9CA3AF'}
                    label={field.value ?? ''}
                    onLabelChange={field.onChange}
                    onColorChange={(hex) =>
                      setValue(`variants.${index}.color`, hex, { shouldDirty: true })
                    }
                  />
                )}
              />
            </FormField>

            <FormField
              label="PRECIO / SUBTOTAL USD *"
              htmlFor={`variant-${index}-price`}
              error={errors?.price?.message}
            >
              <div className="space-y-2">
                <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">
                  <Controller
                    control={control}
                    name={`variants.${index}.price`}
                    render={({ field }) => (
                      <CurrencyInput
                        id={`variant-${index}-price`}
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        hasError={Boolean(errors?.price?.message)}
                      />
                    )}
                  />
                  <div className="relative">
                    <input
                      id={`variant-${index}-iva`}
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      inputMode="numeric"
                      aria-label="Porcentaje de IVA"
                      className={cn(detailInputClassName, 'pr-7')}
                      {...register(`variants.${index}.ivaPercent`, {
                        valueAsNumber: true,
                      })}
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                      %
                    </span>
                  </div>
                </div>
                {errors?.ivaPercent?.message && (
                  <p className="text-[12px] font-medium text-rose-600">
                    {errors.ivaPercent.message}
                  </p>
                )}
                <div className="rounded-md border border-gray-200 bg-gray-50/80 px-3 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between text-gray-500 dark:text-slate-400">
                    <span>Precio sin IVA</span>
                    <span className="font-medium text-gray-700 dark:text-slate-200">
                      {formatCurrency(subtotal, 'USD', 4)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-gray-500 dark:text-slate-400">
                    <span>IVA calculado ({ivaPercent}%)</span>
                    <span className="font-medium text-gray-700 dark:text-slate-200">
                      {formatCurrency(ivaAmount, 'USD', 4)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between border-t border-gray-200 pt-1 font-semibold text-gray-800 dark:border-slate-700 dark:text-slate-100">
                    <span>Precio con IVA</span>
                    <span>{formatCurrency(total, 'USD', 4)}</span>
                  </div>
                </div>
              </div>
            </FormField>

            {/* Fila 3: Imagen (Se mantiene tu lógica intacta) */}
            <FormField label="Imagen de la variante" className="sm:col-span-2" error={errors?.imageUrl?.message}>
              <div className="flex items-start gap-4">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 dark:border-slate-800 dark:bg-slate-800">
                  {variant?.imageUrl ? (
                    <Image src={variant.imageUrl} alt="Imagen" fill sizes="80px" className="object-cover" />
                  ) : (
                    <ImageIcon className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 text-gray-300 dark:text-slate-600" />
                  )}
                </div>
                <div className="flex flex-col items-start gap-2">
                  <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                  <Button type="button" variant="outline" size="sm" disabled={isBusy || uploadImage.isPending} onClick={() => fileInputRef.current?.click()} className="gap-1.5 border-gray-300">
                    {uploadImage.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    {variant?.imageUrl ? 'Cambiar imagen' : 'Subir imagen'}
                  </Button>
                  {variant?.imageUrl && (
                    <Button type="button" variant="ghost" size="sm" disabled={isBusy || uploadImage.isPending} onClick={() => setValue(`variants.${index}.imageUrl`, '', { shouldDirty: true })} className="text-red-600 hover:text-red-700 h-7 px-2">
                      Quitar imagen
                    </Button>
                  )}
                </div>
              </div>
            </FormField>

            {/* Fila 4: Descripción (a todo lo ancho) */}
            <FormField label="DESCRIPCIÓN / DETALLE" htmlFor={`variant-${index}-description`} className="sm:col-span-2" error={errors?.description?.message}>
              <Textarea
                id={`variant-${index}-description`}
                rows={3}
                placeholder="Espuma inyectada de alta densidad, base de aluminio cromado..."
                {...register(`variants.${index}.description`)}
                className="resize-none"
              />
            </FormField>

            <details className="group sm:col-span-2 rounded-lg border border-gray-200 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-900/40">
              <summary className="flex cursor-pointer select-none items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-slate-300">
                <span className="flex items-center gap-2">
                  Medidas y especificaciones
                  <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-medium normal-case tracking-normal text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                    Opcional
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 text-gray-400 transition-transform group-open:rotate-180" />
              </summary>
              <div className="border-t border-gray-200 px-4 py-4 dark:border-slate-800">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <SpecField label="Material" htmlFor={`variant-${index}-material`}>
                    <input
                      id={`variant-${index}-material`}
                      className={detailInputClassName}
                      placeholder="Ej: Madera maciza"
                      {...register(`variants.${index}.material`)}
                    />
                  </SpecField>
                  <SpecField label="Tapizado" htmlFor={`variant-${index}-tapizado`}>
                    <input
                      id={`variant-${index}-tapizado`}
                      className={detailInputClassName}
                      placeholder="Ej: Tela bouclé"
                      {...register(`variants.${index}.tapizado`)}
                    />
                  </SpecField>
                  <SpecField label="Estructura" htmlFor={`variant-${index}-estructura`}>
                    <input
                      id={`variant-${index}-estructura`}
                      className={detailInputClassName}
                      placeholder="Ej: Aluminio reforzado"
                      {...register(`variants.${index}.estructura`)}
                    />
                  </SpecField>
                  <SpecField label="Mecanismo" htmlFor={`variant-${index}-mecanismo`}>
                    <input
                      id={`variant-${index}-mecanismo`}
                      className={detailInputClassName}
                      placeholder="Ej: Reclinable manual"
                      {...register(`variants.${index}.mecanismo`)}
                    />
                  </SpecField>
                  <SpecField label="Protección UV" htmlFor={`variant-${index}-uv`}>
                    <input
                      id={`variant-${index}-uv`}
                      className={detailInputClassName}
                      placeholder="Ej: Sí, tratamiento UV50"
                      {...register(`variants.${index}.proteccionUv`)}
                    />
                  </SpecField>
                  <SpecField
                    label="Resistencia intemperie"
                    htmlFor={`variant-${index}-intemperie`}
                  >
                    <input
                      id={`variant-${index}-intemperie`}
                      className={detailInputClassName}
                      placeholder="Ej: Uso exterior"
                      {...register(`variants.${index}.resistenciaIntemperie`)}
                    />
                  </SpecField>
                  <SpecField label="Apilable" htmlFor={`variant-${index}-apilable`}>
                    <input
                      id={`variant-${index}-apilable`}
                      className={detailInputClassName}
                      placeholder="Ej: Hasta 4 unidades"
                      {...register(`variants.${index}.apilable`)}
                    />
                  </SpecField>
                  <SpecField label="Brazos" htmlFor={`variant-${index}-brazos`}>
                    <input
                      id={`variant-${index}-brazos`}
                      className={detailInputClassName}
                      placeholder="Ej: Con brazos de madera"
                      {...register(`variants.${index}.brazos`)}
                    />
                  </SpecField>
                  <SpecField label="Soporte lumbar" htmlFor={`variant-${index}-lumbar`}>
                    <input
                      id={`variant-${index}-lumbar`}
                      className={detailInputClassName}
                      placeholder="Ej: Ajustable"
                      {...register(`variants.${index}.soporteLumbar`)}
                    />
                  </SpecField>
                  <SpecField label="Cabecera" htmlFor={`variant-${index}-cabecera`}>
                    <input
                      id={`variant-${index}-cabecera`}
                      className={detailInputClassName}
                      placeholder="Ej: Cabecera alta"
                      {...register(`variants.${index}.cabecera`)}
                    />
                  </SpecField>
                  <SpecField
                    label="Uso recomendado"
                    htmlFor={`variant-${index}-uso`}
                    className="sm:col-span-2"
                  >
                    <input
                      id={`variant-${index}-uso`}
                      className={detailInputClassName}
                      placeholder="Ej: Sala, terraza, oficina"
                      {...register(`variants.${index}.usoRecomendado`)}
                    />
                  </SpecField>
                </div>

                <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Medidas
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <SpecField label="Ancho total (cm)" htmlFor={`variant-${index}-ancho-total`}>
                    <input
                      id={`variant-${index}-ancho-total`}
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      className={detailInputClassName}
                      placeholder="0"
                      {...register(`variants.${index}.medidas.anchoTotalCm`)}
                    />
                  </SpecField>
                  <SpecField label="Profundidad asiento (cm)" htmlFor={`variant-${index}-profundidad`}>
                    <input
                      id={`variant-${index}-profundidad`}
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      className={detailInputClassName}
                      placeholder="0"
                      {...register(`variants.${index}.medidas.profundidadAsientoCm`)}
                    />
                  </SpecField>
                  <SpecField label="Altura total (cm)" htmlFor={`variant-${index}-altura-total`}>
                    <input
                      id={`variant-${index}-altura-total`}
                      className={detailInputClassName}
                      placeholder="0"
                      {...register(`variants.${index}.medidas.alturaTotalCm`)}
                    />
                  </SpecField>
                  <SpecField label="Altura asiento (cm)" htmlFor={`variant-${index}-altura-asiento`}>
                    <input
                      id={`variant-${index}-altura-asiento`}
                      className={detailInputClassName}
                      placeholder="0"
                      {...register(`variants.${index}.medidas.alturaAsientoCm`)}
                    />
                  </SpecField>
                  <SpecField label="Ancho asiento (cm)" htmlFor={`variant-${index}-ancho-asiento`}>
                    <input
                      id={`variant-${index}-ancho-asiento`}
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      className={detailInputClassName}
                      placeholder="0"
                      {...register(`variants.${index}.medidas.anchoAsientoCm`)}
                    />
                  </SpecField>
                  <SpecField label="Peso (kg)" htmlFor={`variant-${index}-peso`}>
                    <input
                      id={`variant-${index}-peso`}
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      className={detailInputClassName}
                      placeholder="0"
                      {...register(`variants.${index}.medidas.pesoKg`)}
                    />
                  </SpecField>
                </div>
                <p className="mt-3 text-[11px] text-gray-400 dark:text-slate-500">
                  Estos campos ya existen en el catálogo; se guardan con la variante pero aún
                  no se usan en la tabla de productos.
                </p>
              </div>
            </details>

            {/* Sección especial de Garantía */}
            <FormField
              label="Garantía"
              htmlFor={`variant-${index}-warranty`}
              className="sm:col-span-2"
              error={errors?.garantiaId?.message}
            >
              <div className="relative">
                <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
                <Controller
                  control={control}
                  name={`variants.${index}.garantiaId`}
                  render={({ field }) => (
                    <select
                      id={`variant-${index}-warranty`}
                      value={field.value ?? ''}
                      onChange={(event) =>
                        field.onChange(
                          event.target.value ? Number(event.target.value) : null
                        )
                      }
                      onBlur={field.onBlur}
                      disabled={isBusy}
                      className={`${detailInputClassName} appearance-none pl-9 pr-9`}
                    >
                      <option value="">Sin garantía</option>
                      {(warrantiesQuery.data?.data ?? []).map((warranty) => (
                        <option
                          key={warranty.id}
                          value={warranty.id}
                          disabled={
                            !warranty.isActive &&
                            Number(field.value) !== warranty.id
                          }
                        >
                          {warrantyLabel(warranty)}
                          {warranty.isActive ? '' : ' (inactiva)'}
                        </option>
                      ))}
                    </select>
                  )}
                />
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              </div>
              {warrantiesQuery.isError && (
                <p className="text-xs text-amber-600">
                  No se pudieron cargar las garantías.
                </p>
              )}
            </FormField>

            {/* Integraciones (Kommo, Meta, Contifico) */}
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2 pt-4 border-t border-gray-100 dark:border-slate-800">
              <KommoTemplateField form={form} index={index} initialTemplate={initialTemplate} />
              
              {variant?.id && (
                <>
                  <MetaMappingField
                    productId={productId}
                    variantId={variant.id}
                    sku={variant.sku}
                    variantName={variant.name}
                    initialRetailerId={initialMetaRetailerId}
                    initialMappingLocked={initialMetaMappingLocked}
                    isBusy={isBusy}
                  />
                  <ContificoMappingField
                    productId={productId}
                    variantId={variant.id}
                    sku={variant.sku}
                    variantName={variant.name}
                    initialContificoId={initialContificoId}
                    initialContificoSku={initialContificoSku}
                    initialContificoMappingLocked={initialContificoMappingLocked}
                    isBusy={isBusy}
                  />
                </>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
}