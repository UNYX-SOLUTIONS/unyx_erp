export type TopbarBadgeTone = 'green' | 'yellow' | 'orange' | 'red' | 'blue' | 'gray';

export interface TopbarBreadcrumbSegment {
  label: string;
  href?: string;
}

export interface TopbarPageConfig {
  breadcrumb?: TopbarBreadcrumbSegment[];
  badge?: string;
  badgeTone?: TopbarBadgeTone;
  subtitle?: string;
  action?: 'sync-knowledge';
  actionMeta?: string;
}

export const TOPBAR_PAGE_CONFIG: Record<string, TopbarPageConfig> = {
  '/ai/knowledge-base/summary': {
    breadcrumb: [
      { label: 'KB-01' },
      { label: 'Modelo IA' },
      { label: 'Resumen' },
    ],
    badge: 'Base operativa',
    badgeTone: 'green',
    action: 'sync-knowledge',
    actionMeta: 'Última sincronización: 21 Sep 2026, 16:32',
  },
  '/operations/warehouse/products': {
    breadcrumb: [
      { label: 'Inicio', href: '/operations/dashboard' },
      { label: 'Bodega', href: '/operations/warehouse/inventory' },
      { label: 'Productos' },
    ],
    subtitle: 'Bodega · Productos',
  },
  '/operations/warehouse/categories': {
    breadcrumb: [
      { label: 'Inicio', href: '/operations/dashboard' },
      { label: 'Bodega', href: '/operations/warehouse/inventory' },
      { label: 'Categorías' },
    ],
    subtitle: 'Bodega · Categorías',
  },
  '/operations/settings/integrations/meta': {
    breadcrumb: [
      { label: 'Inicio', href: '/operations/dashboard' },
      { label: 'Ajustes', href: '/operations/settings/profile' },
      { label: 'Integraciones' },
      { label: 'Meta Commerce' },
    ],
    subtitle: 'Integraciones · Meta Commerce',
  },
};
