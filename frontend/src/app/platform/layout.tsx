'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, Building2, Layers, ScrollText, Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import {
  PLATFORM_LEVEL_LABELS,
  PlatformLevelBadge,
} from '@/features/platform/components/PlatformBadges';
import { SplashScreen } from '@/components/SplashScreen';

const PLATFORM_NAV = [
  { href: '/platform', label: 'Empresas', icon: Building2, exact: true },
  { href: '/platform/plans', label: 'Planes', icon: Layers, exact: false },
  { href: '/platform/audit', label: 'Auditoría', icon: ScrollText, exact: false },
];

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const platformAdmin = useAuthStore((state) => state.platformAdmin);
  const impersonation = useAuthStore((state) => state.impersonation);
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    if (!accessToken) {
      router.replace('/login');
      return;
    }
    if (!platformAdmin || impersonation) {
      router.replace('/operations/dashboard');
    }
  }, [isHydrated, accessToken, platformAdmin, impersonation, router]);

  if (!isHydrated || !accessToken || !platformAdmin || impersonation) {
    return <SplashScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-6 py-3">
          <Link href="/platform" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Shield className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-semibold tracking-tight text-slate-900">
                UNYX Platform
              </span>
              <span className="block text-[11px] text-slate-500">Consola de plataforma</span>
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {PLATFORM_NAV.map((item) => {
              const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-medium text-slate-900">
                {user?.firstName} {user?.lastName}
              </p>
              <PlatformLevelBadge level={platformAdmin.level} />
            </div>
            <Link
              href="/operations/dashboard"
              className="flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver al ERP
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">{children}</main>

      <footer className="border-t border-slate-200 px-6 py-4 text-center text-[11px] text-slate-400">
        {PLATFORM_LEVEL_LABELS[platformAdmin.level]} · Acciones auditadas en platform_audit_logs
      </footer>
    </div>
  );
}
