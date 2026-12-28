// frontend/src/features/warehouse/inventory/components/InventoryFilters.tsx

'use client';

import { X } from 'lucide-react';
import { FilterSelect } from '@/components/filters/FilterSelect';
import { SearchInput } from '@/components/filters/SearchInput';
import { Button } from '@/components/ui/button';

interface Props {
  search: string;
  onSearchChange: (value: string) => void;
  category: string;
  onCategoryChange: (value: string) => void;
  categoryOptions: Array<{ label: string; value: string }>;
  availability: string;
  onAvailabilityChange: (value: string) => void;
  warehouse: string;
  onWarehouseChange: (value: string) => void;
  warehouseOptions: Array<{ label: string; value: string }>;
  location: string;
  onLocationChange: (value: string) => void;
  locationOptions: Array<{ label: string; value: string }>;
  onClear: () => void;
  hasFilters: boolean;
}

export function InventoryFilters({
  search,
  onSearchChange,
  category,
  onCategoryChange,
  categoryOptions,
  availability,
  onAvailabilityChange,
  warehouse,
  onWarehouseChange,
  warehouseOptions,
  location,
  onLocationChange,
  locationOptions,
  onClear,
  hasFilters,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <SearchInput
        value={search}
        onChange={onSearchChange}
        placeholder="Buscar producto, SKU o ubicación..."
        className="min-w-[260px] max-w-[360px] flex-1"
      />
      <FilterSelect
        label="Categoría"
        options={categoryOptions}
        value={category}
        onChange={onCategoryChange}
        className="w-48"
      />
      <FilterSelect
        label="Disponibilidad"
        options={[
          { label: 'Todos', value: 'all' },
          { label: 'Disponible', value: 'available' },
          { label: 'Stock bajo', value: 'low' },
          { label: 'Sin stock', value: 'out' },
        ]}
        value={availability}
        onChange={onAvailabilityChange}
        className="w-44"
      />
      <FilterSelect
        label="Bodega"
        options={warehouseOptions}
        value={warehouse}
        onChange={onWarehouseChange}
        className="w-52"
      />
      <FilterSelect
        label="Ubicación"
        options={locationOptions}
        value={location}
        onChange={onLocationChange}
        className="w-52"
      />
      {hasFilters && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClear}
          className="gap-1.5 text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
          Limpiar filtros
        </Button>
      )}
    </div>
  );
}
