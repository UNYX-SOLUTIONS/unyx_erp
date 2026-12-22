'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { ModulePermissionGuard } from '@/components/layout/ModulePermissionGuard';
import { SplashScreen } from '@/components/SplashScreen';
import { ImpersonationBanner } from '@/features/platform/components/ImpersonationBanner';
import { cn } from '@/lib/utils';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isSettingsRoute = pathname?.startsWith('/operations/settings') ?? false;
  const accessToken = useAuthStore((state) => state.accessToken);
  const companyId = useAuthStore((state) => state.company?.id ?? null);
  const isHydrated = useAuthStore((state) => state.isHydrated);

  useEffect(() => {
    if (isHydrated && !accessToken) {
      router.replace('/login');
    }
  }, [isHydrated, accessToken, router]);

  if (!isHydrated) {
    return <SplashScreen />;
  }

  if (!accessToken) {
    return null;
  }

  return (
    <div className="fixed inset-0 flex h-screen w-full overflow-hidden supports-[height:100dvh]:h-dvh">
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ImpersonationBanner />
        <Topbar />
        <main
          key={companyId ?? 'no-company'}
          className={cn(
            'min-h-0 flex-1 bg-gray-50 dark:bg-slate-950',
            isSettingsRoute
              ? 'flex flex-col overflow-hidden p-0'
              : 'space-y-6 overflow-y-auto overscroll-y-contain p-6'
          )}
        >
          <ModulePermissionGuard>{children}</ModulePermissionGuard>
        </main>
      </div>
    </div>
  );
}
