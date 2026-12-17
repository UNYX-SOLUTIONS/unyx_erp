import { useProductDetailStore } from '@/features/ai-knowledge-base/products/stores/product-detail-store';
import { useNewOrderPanelStore } from '@/features/orders/stores/new-order-panel.store';
import { useCountStore } from '@/features/warehouse/counts/stores/count-store';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import { useTransferStore } from '@/features/warehouse/transfers/stores/transfer-store';
import { useCompanyStore } from '@/stores/company-store';

export function resetTenantClientState(nextCompanyId?: string | null): void {
  useLocationStore.getState().reset();
  useTransferStore.getState().reset();
  useCountStore.getState().reset();
  useProductDetailStore.getState().close();
  useNewOrderPanelStore.getState().close();
  useCompanyStore.getState().setActiveCompanyId(nextCompanyId ?? null);

  if (typeof window === 'undefined') {
    return;
  }

  try {
    const keysToRemove: string[] = [];
    for (let index = 0; index < window.sessionStorage.length; index += 1) {
      const key = window.sessionStorage.key(index);
      if (key?.startsWith('unyx:')) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Limpieza best-effort en navegadores con restricciones de sessionStorage.
  }
}

export function resolvePostSwitchRoute(pathname: string | null): string | null {
  if (!pathname) {
    return null;
  }

  if (pathname.startsWith('/operations/orders/') && pathname !== '/operations/orders') {
    return '/operations/orders';
  }
  if (
    pathname.startsWith('/operations/warehouse/transfers/') &&
    pathname !== '/operations/warehouse/transfers'
  ) {
    return '/operations/warehouse/transfers';
  }
  if (
    pathname.startsWith('/operations/warehouse/counts/') &&
    pathname !== '/operations/warehouse/counts'
  ) {
    return '/operations/warehouse/counts';
  }
  if (
    pathname.startsWith('/operations/warehouse/locations/') &&
    pathname !== '/operations/warehouse/locations'
  ) {
    return '/operations/warehouse/locations';
  }
  if (
    pathname.startsWith('/operations/warehouse/inventory/') &&
    pathname !== '/operations/warehouse/inventory' &&
    pathname !== '/operations/warehouse/inventory/new' &&
    pathname !== '/operations/warehouse/inventory/categories'
  ) {
    return '/operations/warehouse/inventory';
  }
  if (
    pathname.startsWith('/operations/sales/') &&
    pathname !== '/operations/sales' &&
    pathname !== '/operations/sales/new' &&
    pathname !== '/operations/sales/invoices'
  ) {
    return '/operations/sales';
  }

  return null;
}
