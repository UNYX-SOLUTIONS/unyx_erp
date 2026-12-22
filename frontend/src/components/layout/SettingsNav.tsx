// frontend/src/components/layout/SettingsNav.tsx

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';

interface SettingsNavGroup {
  title: string;
  items: { title: string; href: string }[];
}

const SETTINGS_NAV: SettingsNavGroup[] = [
  {
    title: 'Perfil',
    items: [{ title: 'Configuración del perfil', href: '/operations/settings/profile' }],
  },
  {
    title: 'Espacio de trabajo',
    items: [
      { title: 'Configuración del espacio', href: '/operations/settings/company' },
      { title: 'Bodegas', href: '/operations/settings/warehouses' },
    ],
  },
  {
    title: 'Facturación',
    items: [{ title: 'Facturación', href: '/operations/settings/billing' }],
  },
  {
    title: 'Gestión de usuarios',
    items: [
      { title: 'Usuarios', href: '/operations/settings/users' },
      { title: 'Roles y permisos', href: '/operations/settings/roles' },
    ],
  },
  {
    title: 'Integraciones',
    items: [
      {
        title: 'Meta Commerce',
        href: '/operations/settings/integrations/meta',
      },
    ],
  },
];

export function SettingsNav() {
  const pathname = usePathname();
  const { user } = useCurrentUser();
  const canManageUsers =
    user?.role === 'SYSTEM' ||
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.isSuperAdmin;
  const canManageBilling = user?.role === 'OWNER' || user?.role === 'SYSTEM';
  const restrictedGroups = new Set([
    'Espacio de trabajo',
    'Gestión de usuarios',
    'Integraciones',
    'Facturación',
  ]);
  const groups = SETTINGS_NAV.filter((group) => {
    if (group.title === 'Facturación') {
      return canManageBilling;
    }
    return canManageUsers || !restrictedGroups.has(group.title);
  });

  return (
    <aside className="max-h-48 shrink-0 overflow-y-auto overscroll-y-contain border-b border-gray-200 bg-gray-50 p-4 dark:border-slate-800 dark:bg-slate-950 md:h-full md:max-h-none md:w-60 md:border-b-0 md:border-r md:p-6">
      <h2 className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Ajustes
      </h2>
      <nav className="mt-3 space-y-4">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              {group.title}
            </p>
            <div className="mt-1 space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'block rounded-lg px-3 py-2 text-sm transition-colors',
                      isActive
                        ? 'bg-blue-50 font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                        : 'text-gray-600 hover:bg-gray-200/60 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                    )}
                  >
                    {item.title}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
