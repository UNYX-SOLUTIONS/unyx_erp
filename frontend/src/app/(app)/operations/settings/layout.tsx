import { SettingsNav } from '@/components/layout/SettingsNav';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
      <SettingsNav />
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain p-6">
        {children}
      </div>
    </div>
  );
}
