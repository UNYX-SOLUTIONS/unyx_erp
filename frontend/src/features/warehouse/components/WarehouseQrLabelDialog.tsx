'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Printer, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface WarehouseQrLabelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labelCode: string;
  qrValue?: string;
  subtitle?: string;
  variant?: 'warehouse' | 'product';
  labelDescription?: string;
}

export function formatProductVariantDescription(
  productName: string,
  variantName?: string | null,
  color?: string | null
): string {
  const base = productName.trim();
  const variant = variantName?.trim();
  const colorLabel = color?.trim();

  if (variant) {
    if (base && variant.toLowerCase().includes(base.toLowerCase())) {
      return variant;
    }
    if (base && variant.toLowerCase() !== base.toLowerCase()) {
      return `${base} – ${variant}`;
    }
    if (!base) {
      return variant;
    }
  }

  if (colorLabel) {
    return base ? `${base} – ${colorLabel}` : colorLabel;
  }

  return base;
}

function resolveCompanyHeader(
  variant: 'warehouse' | 'product'
): { title: string; subtitle: string } {
  return {
    title: 'ALTOSA',
    subtitle: variant === 'product' ? 'MOBILIARIO' : 'BODEGA',
  };
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  tracking: number
): number {
  const chars = Array.from(text);
  if (chars.length === 0) {
    return 0;
  }
  const widthSum = chars.reduce(
    (sum, char) => sum + ctx.measureText(char).width,
    0
  );
  return widthSum + tracking * Math.max(0, chars.length - 1);
}

function drawCenteredTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  tracking: number
) {
  const chars = Array.from(text);
  if (chars.length === 0) {
    return;
  }
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const totalWidth = measureTrackedText(ctx, text, tracking);
  let cursorX = centerX - totalWidth / 2;
  for (const char of chars) {
    ctx.fillText(char, cursorX, y);
    cursorX += ctx.measureText(char).width + tracking;
  }
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRackIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineWidth = Math.max(8, size * 0.08);
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  const pad = size * 0.09;
  const left = x + pad;
  const right = x + size - pad;
  const top = y + pad;
  const bottom = y + size - pad;
  const width = right - left;
  const height = bottom - top;
  const cx = left + width / 2;

  const shelf1 = top + height * 0.5;
  const shelf2 = top + height * 0.8;
  const upperBarY = top + height * 0.14;
  const gapHalf = width * 0.09;
  const hookBottomY = top + height * 0.28;

  ctx.beginPath();
  // Postes verticales (abiertos arriba y con patas abajo)
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.moveTo(right, top);
  ctx.lineTo(right, bottom);

  // Estantes horizontales
  ctx.moveTo(left, shelf1);
  ctx.lineTo(right, shelf1);
  ctx.moveTo(left, shelf2);
  ctx.lineTo(right, shelf2);

  // Dos compartimentos superiores con abertura central
  ctx.moveTo(left, upperBarY);
  ctx.lineTo(cx - gapHalf, upperBarY);
  ctx.lineTo(cx - gapHalf, hookBottomY);
  ctx.moveTo(right, upperBarY);
  ctx.lineTo(cx + gapHalf, upperBarY);
  ctx.lineTo(cx + gapHalf, hookBottomY);

  // Marca central sobre el segundo nivel
  const innerHalf = width * 0.12;
  const innerDropY = shelf1 + (shelf2 - shelf1) * 0.5;
  ctx.moveTo(cx - innerHalf, shelf1);
  ctx.lineTo(cx - innerHalf, innerDropY);
  ctx.lineTo(cx + innerHalf, innerDropY);
  ctx.lineTo(cx + innerHalf, shelf1);
  ctx.stroke();

  ctx.restore();
}

function drawCubeIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(8.5, size * 0.068);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size * 0.44;
  const dx = r * 0.866;
  const dy = r * 0.5;

  const top: [number, number] = [cx, cy - r];
  const topRight: [number, number] = [cx + dx, cy - dy];
  const bottomRight: [number, number] = [cx + dx, cy + dy];
  const bottom: [number, number] = [cx, cy + r];
  const bottomLeft: [number, number] = [cx - dx, cy + dy];
  const topLeft: [number, number] = [cx - dx, cy - dy];

  ctx.beginPath();
  ctx.moveTo(top[0], top[1]);
  ctx.lineTo(topRight[0], topRight[1]);
  ctx.lineTo(bottomRight[0], bottomRight[1]);
  ctx.lineTo(bottom[0], bottom[1]);
  ctx.lineTo(bottomLeft[0], bottomLeft[1]);
  ctx.lineTo(topLeft[0], topLeft[1]);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(topLeft[0], topLeft[1]);
  ctx.moveTo(cx, cy);
  ctx.lineTo(topRight[0], topRight[1]);
  ctx.moveTo(cx, cy);
  ctx.lineTo(bottom[0], bottom[1]);
  ctx.stroke();
  ctx.restore();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  const ellipsis = '…';
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end)}${ellipsis}`).width > maxWidth) {
    end -= 1;
  }
  return `${text.slice(0, Math.max(1, end))}${ellipsis}`;
}

async function renderLabelToPng(params: {
  headerTitle: string;
  headerSubtitle: string;
  labelCode: string;
  labelDescription?: string;
  variant: 'warehouse' | 'product';
  qrDataUrl: string;
}): Promise<string> {
  // Relación exacta 2:1 (50 mm × 25 mm) en alta resolución para impresora térmica
  const width = 1200;
  const height = 600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de etiqueta.');
  }

  // Fondo blanco puro (térmico)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Borde exterior redondeado negro
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 52);
  ctx.stroke();

  const qrSize = 384;
  const qrX = 740;
  const qrY = 108;
  const leftStart = 76;
  const dividerLineEnd = 672;
  const leftWidth = dividerLineEnd - leftStart;
  const headerCenterX = leftStart + leftWidth * 0.46;

  // Marca ALTOSA en mayúsculas con tracking ligero
  ctx.fillStyle = '#000000';
  const titleTracking = 6;
  let companyFontSize = 78;
  ctx.font = `800 ${companyFontSize}px Inter, Arial, sans-serif`;
  while (
    measureTrackedText(ctx, params.headerTitle, titleTracking) > leftWidth - 20 &&
    companyFontSize > 28
  ) {
    companyFontSize -= 2;
    ctx.font = `800 ${companyFontSize}px Inter, Arial, sans-serif`;
  }
  drawCenteredTrackedText(ctx, params.headerTitle, headerCenterX, 138, titleTracking);

  // Subtítulo espaciado (M O B I L I A R I O o B O D E G A)
  const subtitleTracking = params.variant === 'product' ? 10 : 18;
  let subtitleFontSize = params.variant === 'product' ? 30 : 32;
  ctx.font = `600 ${subtitleFontSize}px Inter, Arial, sans-serif`;
  while (
    measureTrackedText(ctx, params.headerSubtitle, subtitleTracking) > leftWidth - 20 &&
    subtitleFontSize > 18
  ) {
    subtitleFontSize -= 2;
    ctx.font = `600 ${subtitleFontSize}px Inter, Arial, sans-serif`;
  }
  drawCenteredTrackedText(
    ctx,
    params.headerSubtitle,
    headerCenterX,
    206,
    subtitleTracking
  );

  // Línea divisoria horizontal
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(leftStart, 256);
  ctx.lineTo(dividerLineEnd, 256);
  ctx.stroke();

  // Parte inferior izquierda: Ícono + separador vertical + código (+ descripción en productos)
  const iconSize = 124;
  const iconX = 78;
  const iconY = 342;
  if (params.variant === 'product') {
    drawCubeIcon(ctx, iconX, iconY, iconSize);
  } else {
    drawRackIcon(ctx, iconX, iconY, iconSize);
  }

  const dividerX = 228;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(dividerX, params.variant === 'product' ? 310 : 326);
  ctx.lineTo(dividerX, params.variant === 'product' ? 502 : 486);
  ctx.stroke();

  const codeStart = 258;
  const codeMaxWidth = 692 - codeStart;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const descriptionText = params.labelDescription?.trim();
  if (params.variant === 'product' && descriptionText) {
    let codeFontSize = 92;
    ctx.font = `800 ${codeFontSize}px Inter, Arial, sans-serif`;
    while (ctx.measureText(params.labelCode).width > codeMaxWidth && codeFontSize > 34) {
      codeFontSize -= 2;
      ctx.font = `800 ${codeFontSize}px Inter, Arial, sans-serif`;
    }
    ctx.fillText(params.labelCode, codeStart, 376);

    let descFontSize = 40;
    ctx.font = `400 ${descFontSize}px Inter, Arial, sans-serif`;
    while (ctx.measureText(descriptionText).width > codeMaxWidth && descFontSize > 22) {
      descFontSize -= 2;
      ctx.font = `400 ${descFontSize}px Inter, Arial, sans-serif`;
    }
    const fittedDescription = truncateTextToWidth(ctx, descriptionText, codeMaxWidth);
    ctx.fillText(fittedDescription, codeStart, 466);
  } else {
    let codeFontSize = 84;
    ctx.font = `800 ${codeFontSize}px Inter, Arial, sans-serif`;
    while (ctx.measureText(params.labelCode).width > codeMaxWidth && codeFontSize > 30) {
      codeFontSize -= 2;
      ctx.font = `800 ${codeFontSize}px Inter, Arial, sans-serif`;
    }
    ctx.fillText(params.labelCode, codeStart, 406);
  }

  // Código QR a la derecha
  const qrImage = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = params.qrDataUrl;
  });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImage, qrX, qrY, qrSize, qrSize);

  return canvas.toDataURL('image/png');
}

export function WarehouseQrLabelDialog({
  open,
  onOpenChange,
  labelCode,
  qrValue,
  subtitle,
  variant = 'warehouse',
  labelDescription,
}: WarehouseQrLabelDialogProps) {
  const { title: headerTitle, subtitle: headerSubtitle } =
    resolveCompanyHeader(variant);
  const payload = qrValue || labelCode;
  const isProduct = variant === 'product';
  const trimmedDescription = labelDescription?.trim();

  const [labelPngUrl, setLabelPngUrl] = useState<string>('');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!open || !payload) {
      setLabelPngUrl('');
      return;
    }
    let active = true;
    setGenerating(true);

    void (async () => {
      try {
        const qrDataUrl = await QRCode.toDataURL(payload, {
          width: 384,
          margin: 0,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#FFFFFF' },
        });
        try {
          await document.fonts?.ready;
        } catch {
          // Continuar con fuentes disponibles del sistema
        }
        const pngUrl = await renderLabelToPng({
          headerTitle,
          headerSubtitle,
          labelCode,
          labelDescription: trimmedDescription,
          variant,
          qrDataUrl,
        });
        if (active) {
          setLabelPngUrl(pngUrl);
        }
      } catch {
        if (active) {
          toast.error('No se pudo generar la etiqueta QR.');
        }
      } finally {
        if (active) {
          setGenerating(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [
    open,
    payload,
    headerTitle,
    headerSubtitle,
    labelCode,
    trimmedDescription,
    variant,
  ]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      toast.success(
        isProduct
          ? `ID ${payload} copiado al portapapeles.`
          : `Código ${payload} copiado al portapapeles.`
      );
    } catch {
      toast.error(
        isProduct ? 'No se pudo copiar el ID.' : 'No se pudo copiar el código.'
      );
    }
  };

  const handleDownloadPng = () => {
    if (!labelPngUrl) return;
    try {
      const safeFileBase = (labelCode || payload).replace(/[^a-zA-Z0-9._-]/g, '_');
      const link = document.createElement('a');
      link.href = labelPngUrl;
      link.download = `etiqueta-${safeFileBase}.png`;
      link.click();
    } catch {
      toast.error('No se pudo exportar la etiqueta en PNG.');
    }
  };

  const handlePrint = () => {
    if (!labelPngUrl) return;
    try {
      const win = window.open('', '_blank', 'width=760,height=440');
      if (!win) {
        toast.error('Permite las ventanas emergentes para imprimir la etiqueta.');
        return;
      }
      win.document.write(`<!DOCTYPE html>
<html>
  <head>
    <title>Etiqueta 50x25mm - ${labelCode}</title>
    <style>
      @page { size: 50mm 25mm; margin: 0; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 50mm; height: 25mm; overflow: hidden; background: #fff; }
      img { display: block; width: 50mm; height: 25mm; image-rendering: pixelated; }
    </style>
  </head>
  <body>
    <img src="${labelPngUrl}" alt="Etiqueta QR ${labelCode}" onload="window.focus(); window.print();" />
  </body>
</html>`);
      win.document.close();
    } catch {
      toast.error('No se pudo preparar la impresión de la etiqueta.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <QrCode className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">
              {isProduct
                ? 'Etiqueta de producto con código QR'
                : 'Etiqueta con código QR'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {isProduct
                ? subtitle
                  ? `${subtitle} · ID ${payload}`
                  : `ID ${payload}`
                : subtitle
                  ? `${subtitle} · Código ${labelCode}`
                  : `Código ${labelCode}`}
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* Vista previa fiel de la etiqueta térmica 50 mm × 25 mm (2:1) */}
        <div className="space-y-2 rounded-xl bg-gray-100 p-4 dark:bg-slate-800/70">
          <div className="mx-auto aspect-[2/1] w-full max-w-[440px] overflow-hidden rounded-2xl bg-white shadow-sm">
            {generating || !labelPngUrl ? (
              <div className="h-full w-full animate-pulse bg-gray-200" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={labelPngUrl}
                alt={`Etiqueta 50x25mm ${labelCode}`}
                className="h-full w-full object-contain"
              />
            )}
          </div>

          <div className="mx-auto flex max-w-[440px] items-center justify-between text-[11px] text-gray-500 dark:text-slate-400">
            <span>Formato térmico: 50 mm × 25 mm</span>
            <span className="font-mono">
              {isProduct ? `QR (ID): ${payload}` : `QR: ${payload}`}
            </span>
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCopyCode()}
            className="gap-1.5"
          >
            <Copy className="h-3.5 w-3.5" />
            {isProduct ? 'Copiar ID' : 'Copiar código'}
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadPng}
              disabled={!labelPngUrl}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar PNG
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              disabled={!labelPngUrl}
              className="gap-1.5 bg-blue-700 text-white hover:bg-blue-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir etiqueta
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
