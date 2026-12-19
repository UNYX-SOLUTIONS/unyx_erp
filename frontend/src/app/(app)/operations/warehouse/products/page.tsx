import type { Metadata } from 'next';
import { ProductsPageContent } from '@/features/ai-knowledge-base/products/components/ProductsPageContent';

export const metadata: Metadata = {
  title: 'Productos · Bodega',
};

export default function WarehouseProductsPage() {
  return <ProductsPageContent />;
}
