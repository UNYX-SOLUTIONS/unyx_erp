'use client';

import { useState } from 'react';
import { Package } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ProductThumbnailSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<ProductThumbnailSize, { box: string; icon: string }> = {
  xs: { box: 'h-8 w-8', icon: 'h-3.5 w-3.5' },
  sm: { box: 'h-9 w-9', icon: 'h-4 w-4' },
  md: { box: 'h-12 w-12', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14', icon: 'h-6 w-6' },
};

interface ProductThumbnailProps {
  src?: string | null;
  alt: string;
  size?: ProductThumbnailSize;
  className?: string;
}

const PROXY_HOSTS = new Set([
  'api.altosamobiliario.com',
  'altosamobiliario.com',
  'www.altosamobiliario.com',
]);

export function resolveProductImageSrc(
  rawUrl: string | null | undefined
): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (PROXY_HOSTS.has(parsed.hostname.toLowerCase())) {
        return `/media-proxy?url=${encodeURIComponent(trimmed)}`;
      }
    } catch {
      return null;
    }
  }
  return trimmed;
}

export function ProductThumbnail({
  src,
  alt,
  size = 'sm',
  className,
}: ProductThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = resolveProductImageSrc(src);
  const showImage = Boolean(resolvedSrc && failedSrc !== resolvedSrc);
  const dims = SIZE_CLASSES[size];

  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500',
        dims.box,
        className
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedSrc!}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(resolvedSrc)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Package className={dims.icon} />
      )}
    </span>
  );
}
