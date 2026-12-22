'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useProduct } from '@/features/ai-knowledge-base/products/hooks/useProduct';
import { formatCurrency, formatDate } from '@/lib/formatters';

export default function ProductDetailPage({ params }: { params: { id: string } }) {
  const { data, isLoading, isError } = useProduct(params.id);
  const product = data?.data;
  const activeVariants = (product?.variants ?? []).filter((v) => v.estadoId !== 3);
  const totalStock = activeVariants.reduce((sum, v) => sum + (v.stock ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button asChild variant="outline" size="icon">
            <Link href="/operations/warehouse/inventory">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Detalle de producto</h1>
            <p className="text-muted-foreground">
              Información y variantes conectadas a nuestra base de datos
            </p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link href="/operations/warehouse/products">Ir a gestión de productos</Link>
        </Button>
      </div>

      {isLoading && (
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-1/3" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
      )}

      {isError && (
        <Card>
          <CardContent className="p-6 text-muted-foreground">
            No se pudo cargar el producto desde la base de datos.
          </CardContent>
        </Card>
      )}

      {product && (
        <>
          <Card>
            <CardHeader>
              <div className="flex items-start gap-4">
                <ProductThumbnail
                  src={product.thumbnailUrl}
                  alt={product.name}
                  size="lg"
                  className="rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{product.name}</CardTitle>
                    <Badge
                      variant={
                        product.estadoId === 3
                          ? 'destructive'
                          : product.isActive
                            ? 'success'
                            : 'secondary'
                      }
                    >
                      {product.estadoId === 3
                        ? 'Anulado'
                        : product.isActive
                          ? 'Activo'
                          : 'Inactivo'}
                    </Badge>
                  </div>
                  <CardDescription className="mt-1">
                    SKU: <span className="font-mono font-medium">{product.sku}</span>
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <p className="text-sm text-muted-foreground">Precio</p>
                <p className="font-semibold">
                  {product.price !== null
                    ? `${product.priceFrom ? 'Desde ' : ''}${formatCurrency(product.price)}`
                    : 'Sin precio'}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Stock total</p>
                <p className="font-semibold">{totalStock} u.</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Categoría</p>
                <p className="font-semibold">{product.category ?? product.line ?? '—'}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Subcategoría</p>
                <p className="font-semibold">{product.subcategory ?? '—'}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Creado</p>
                <p className="font-semibold">{formatDate(product.createdAt)}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Variantes ({product.variants.length})</CardTitle>
              <CardDescription>
                Existencias, precios y estado de cada variante en la BD del ERP.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {product.variants.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  Este producto no tiene variantes registradas.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Variante</TableHead>
                        <TableHead>SKU</TableHead>
                        <TableHead>Color</TableHead>
                        <TableHead className="text-right">Precio sin IVA</TableHead>
                        <TableHead className="text-right">Stock</TableHead>
                        <TableHead>Estado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {product.variants.map((variant) => (
                        <TableRow key={variant.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <ProductThumbnail
                                src={variant.imageUrl ?? product.thumbnailUrl}
                                alt={variant.name}
                                size="xs"
                              />
                              <span className="font-medium">{variant.name}</span>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{variant.sku}</TableCell>
                          <TableCell>{variant.color ?? '—'}</TableCell>
                          <TableCell className="text-right">
                            {variant.price !== null
                              ? formatCurrency(variant.price, 'USD', 4)
                              : '—'}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {variant.stock} u.
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                variant.estadoId === 3
                                  ? 'destructive'
                                  : variant.isActive
                                    ? 'success'
                                    : 'secondary'
                              }
                            >
                              {variant.estadoId === 3
                                ? 'Anulada'
                                : variant.isActive
                                  ? 'Activa'
                                  : 'Inactiva'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
