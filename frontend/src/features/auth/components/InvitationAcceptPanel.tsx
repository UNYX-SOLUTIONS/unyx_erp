'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { AxiosError } from 'axios';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/formatters';
import { getApiErrorMessage } from '@/lib/utils';
import { useAcceptInvitation } from '../hooks/useAcceptInvitation';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { useInvitationInfo } from '../hooks/useInvitationInfo';
import { useLogout } from '../hooks/useLogout';
import { ROLE_LABELS } from '../types/auth-types';

interface InvitationAcceptPanelProps {
  token: string;
}

function LoadingState() {
  return (
    <div className="flex items-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" />
      Validando invitación...
    </div>
  );
}

export function InvitationAcceptPanel({ token }: InvitationAcceptPanelProps) {
  const router = useRouter();
  const invitationQuery = useInvitationInfo(token);
  const acceptInvitation = useAcceptInvitation();
  const logout = useLogout();
  const { user, isAuthenticated, isHydrated } = useCurrentUser();

  const invitation = invitationQuery.data?.data;
  const emailMatches = Boolean(
    user && invitation && user.email.toLowerCase() === invitation.email.toLowerCase()
  );

  const invitationPath = `/invite/${encodeURIComponent(token)}`;
  const loginPath = `/login?next=${encodeURIComponent(invitationPath)}`;
  const registerPath = `/register?invite=${encodeURIComponent(token)}`;

  if (!isHydrated || invitationQuery.isPending) {
    return <LoadingState />;
  }

  if (invitationQuery.isError) {
    return (
      <div>
        <h1 className="mb-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900">
          Invitación no válida
        </h1>
        <p className="mb-6 text-[14px] leading-relaxed text-slate-500">
          {getApiErrorMessage(
            invitationQuery.error as AxiosError,
            'El enlace de invitación no existe, expiró o fue revocado.'
          )}
        </p>
        <Link
          href="/login"
          className="text-[13px] font-medium text-unyx-700 transition-colors hover:text-unyx-800 hover:underline"
        >
          Volver a iniciar sesión
        </Link>
      </div>
    );
  }

  if (!invitation) {
    return <LoadingState />;
  }

  const handleAccept = () => {
    acceptInvitation.mutate(
      { token },
      {
        onSuccess: () => {
          toast.success(`Ahora formas parte de ${invitation.companyName}`);
          router.replace('/operations/dashboard');
        },
        onError: (error) => {
          toast.error(getApiErrorMessage(error, 'No se pudo aceptar la invitación.'));
        },
      }
    );
  };

  const handleSwitchAccount = () => {
    logout.mutate({ redirectTo: invitationPath });
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="mb-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[30px]">
          Invitación a tu equipo
        </h1>
        <p className="text-[14px] font-normal leading-relaxed text-slate-500">
          Revisa los datos y acepta para acceder al espacio de trabajo.
        </p>
      </div>

      <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <div className="flex items-center gap-2 font-medium text-slate-900">
          <Building2 className="h-4 w-4" />
          {invitation.companyName}
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
          <Mail className="h-3.5 w-3.5" />
          {invitation.email}
        </div>
        <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5" />
          Rol: {ROLE_LABELS[invitation.role]} · Expira {formatDateTime(invitation.expiresAt)}
        </div>
      </div>

      {isAuthenticated ? (
        emailMatches ? (
          <div className="space-y-4">
            <Button
              type="button"
              className="h-[50px] w-full text-[15px]"
              disabled={acceptInvitation.isPending}
              onClick={handleAccept}
            >
              {acceptInvitation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              )}
              Unirme a {invitation.companyName}
            </Button>
            <p className="text-center text-[12px] text-slate-500">
              Has iniciado sesión como {user?.email}.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Estás conectado como <strong>{user?.email}</strong>, pero esta invitación es para{' '}
                <strong>{invitation.email}</strong>. Cambia de cuenta para aceptarla.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-[46px] w-full"
              disabled={logout.isPending}
              onClick={handleSwitchAccount}
            >
              {logout.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="mr-2 h-4 w-4" />
              )}
              {invitation.accountExists
                ? 'Cerrar sesión y usar otra cuenta'
                : 'Cerrar sesión y crear cuenta'}
            </Button>
          </div>
        )
      ) : invitation.accountExists ? (
        <div className="space-y-4">
          <Link
            href={loginPath}
            className="flex h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-unyx-700 text-[15px] font-medium text-white shadow-sm transition-all duration-150 hover:bg-unyx-800 hover:shadow active:scale-[0.99] active:bg-unyx-900 focus:outline-none focus:ring-2 focus:ring-unyx-700 focus:ring-offset-2"
          >
            <LogIn className="h-4 w-4" />
            Iniciar sesión para aceptar
          </Link>
          <p className="text-center text-[12px] text-slate-500">
            Ya existe una cuenta con este correo electrónico.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <Link
            href={registerPath}
            className="flex h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-unyx-700 text-[15px] font-medium text-white shadow-sm transition-all duration-150 hover:bg-unyx-800 hover:shadow active:scale-[0.99] active:bg-unyx-900 focus:outline-none focus:ring-2 focus:ring-unyx-700 focus:ring-offset-2"
          >
            <UserPlus className="h-4 w-4" />
            Crear cuenta y aceptar
          </Link>
          <p className="text-center text-[12px] text-slate-500">
            Completa tus datos para crear la cuenta y unirte al equipo.
          </p>
        </div>
      )}

      <div className="flex items-center justify-center gap-1.5 pt-8 text-slate-400">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span className="text-[12px] font-normal tracking-tight text-slate-500">
          Espacio seguro multiempresa administrado por UNYX
        </span>
      </div>
    </div>
  );
}
