'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { RegisterForm } from './RegisterForm';

function RegisterFormWithParams() {
  const searchParams = useSearchParams();
  return <RegisterForm inviteToken={searchParams.get('invite')} />;
}

export function RegisterPanel() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando...
        </div>
      }
    >
      <RegisterFormWithParams />
    </Suspense>
  );
}
