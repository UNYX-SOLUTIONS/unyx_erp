import type { ColumnDef } from '@tanstack/react-table';
import { LastUpdateCell } from './components/LastUpdateCell';
import { PriceCell } from './components/PriceCell';
import { ProductActions } from './components/ProductActions';
import { ProductCell } from './components/ProductCell';
import { ValidationCell } from './components/ValidationCell';
import { VariantsCell } from './components/VariantsCell';
import type { Product } from './types/product.types';

const stockFormatter = new Intl.NumberFormat('es-EC');

export const productColumns: ColumnDef<Product, unknown>[] = [
  {
    id: 'product',
    header: 'Producto / SKU',
    size: 340,
    enableSorting: false,
    cell: ({ row }) => <ProductCell product={row.original} />,
  },
  {
    id: 'variants',
    header: 'Variantes',
    size: 150,
    enableSorting: false,
    cell: ({ row }) => <VariantsCell variants={row.original.variants} />,
  },
  {
    id: 'price',
    header: 'Precio',
    size: 120,
    enableSorting: false,
    cell: ({ row }) => <PriceCell price={row.original.price} priceFrom={row.original.priceFrom} />,
  },
  {
    id: 'validation',
    header: 'Validación',
    size: 180,
    enableSorting: false,
    cell: ({ row }) => <ValidationCell status={row.original.status} />,
  },
  {
    id: 'stock',
    header: 'Stock',
    size: 140,
    enableSorting: false,
    cell: ({ row }) => {
      const total = row.original.variantDetails
        .filter((variant) => variant.estadoId !== 3)
        .reduce((sum, variant) => sum + (variant.stock ?? 0), 0);
      return (
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            {stockFormatter.format(total)} uds
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-slate-500">
            BD ERP
          </span>
        </div>
      );
    },
  },
  {
    id: 'lastUpdate',
    header: 'Última actualización',
    size: 170,
    enableSorting: false,
    cell: ({ row }) => <LastUpdateCell lastUpdate={row.original.lastUpdate} />,
  },
  {
    id: 'actions',
    header: () => <span className="block text-right">Acciones</span>,
    size: 190,
    enableSorting: false,
    cell: ({ row }) => <ProductActions product={row.original} />,
  },
];
