import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Boxes,
  Calculator,
  Calendar,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Library,
  MapPin,
  Package,
  Settings,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  Tags,
  Truck,
} from 'lucide-react';
import type { CompanyRole } from '@/features/auth/types/auth-types';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  permission?: string;
  roles?: CompanyRole[];
}

export interface NavSubcategory {
  title: string;
  icon: LucideIcon;
  items: NavItem[];
  permission?: string;
  roles?: CompanyRole[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
  subcategories?: NavSubcategory[];
  roles?: CompanyRole[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Operaciones',
    items: [
      { title: 'Inicio', href: '/operations/dashboard', icon: LayoutDashboard },
      {
        title: 'Pedidos',
        href: '/operations/orders',
        icon: ShoppingCart,
        permission: 'orders.view',
      },
    ],
    subcategories: [
      {
        title: 'Bodega',
        icon: Package,
        permission: 'warehouses.view',
        items: [
          { title: 'Inventario', href: '/operations/warehouse/inventory', icon: Package },
          { title: 'Productos', href: '/operations/warehouse/products', icon: Boxes },
          { title: 'Categorías', href: '/operations/warehouse/categories', icon: Tags },
          { title: 'Picking', href: '/operations/warehouse/picking', icon: ClipboardList },
          { title: 'Movimientos', href: '/operations/warehouse/movements', icon: ArrowLeftRight },
          { title: 'Transferencias', href: '/operations/warehouse/transfers', icon: Truck },
          { title: 'Conteos', href: '/operations/warehouse/counts', icon: Calculator },
          { title: 'Bodegas y ubicaciones', href: '/operations/warehouse/locations', icon: MapPin },
        ],
      },
      {
        title: 'Logística',
        icon: Truck,
        permission: 'logistics.view',
        items: [
          { title: 'Centro de control', href: '/operations/logistics/control-center', icon: Truck },
          { title: 'Agenda', href: '/operations/logistics/schedule', icon: Calendar },
          { title: 'Incidencias', href: '/operations/logistics/incidents', icon: AlertTriangle },
        ],
      },
    ],
  },
  {
    title: 'Inteligencia Artificial',
    roles: ['SYSTEM', 'OWNER', 'ADMIN'],
    items: [],
    subcategories: [
      {
        title: 'Base de conocimiento',
        icon: BookOpen,
        items: [
          { title: 'Resumen', href: '/ai/knowledge-base/summary', icon: FileText },
          { title: 'Ubicaciones', href: '/ai/knowledge-base/locations', icon: MapPin },
          { title: 'Catálogos', href: '/ai/knowledge-base/catalogs', icon: Library },
          {
            title: 'Garantías',
            href: '/ai/knowledge-base/warranties',
            icon: ShieldCheck,
          },
          { title: 'Configuración IA', href: '/ai/settings', icon: Settings2 },
        ],
      },
    ],
  },
];

export const FOOTER_NAV: NavItem[] = [
  { title: 'Configuración', href: '/operations/settings/profile', icon: Settings },
];
