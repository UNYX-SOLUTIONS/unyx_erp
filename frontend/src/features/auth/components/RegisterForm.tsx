'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { AxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { AlertCircle, Building2, Loader2, Mail, ShieldCheck, User } from 'lucide-react';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  acceptInvitationSchema,
  registerCompanySchema,
  type AcceptInvitationInput,
  type RegisterCompanyInput,
} from '../schemas/auth-schema';
import { useInvitationInfo } from '../hooks/useInvitationInfo';
import { useRegisterCompany } from '../hooks/useRegisterCompany';
import { useAcceptInvitation } from '../hooks/useAcceptInvitation';
import { ROLE_LABELS } from '../types/auth-types';

interface RegisterFormProps {
  inviteToken: string | null;
}

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p className="flex items-center gap-1 pt-0.5 text-[12px] font-medium text-rose-600">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <Label
      htmlFor={htmlFor}
      className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500"
    >
      {children}
    </Label>
  );
}

export function RegisterForm({ inviteToken }: RegisterFormProps) {
  const router = useRouter();
  const invitation = useInvitationInfo(inviteToken);
  const registerCompany = useRegisterCompany();
  const acceptInvitation = useAcceptInvitation();
  const [generalError, setGeneralError] = useState<string | null>(null);
  const isInvite = Boolean(inviteToken);
  const invitationPath = inviteToken
    ? `/invite/${encodeURIComponent(inviteToken)}`
    : '/login';
  const loginToAcceptPath = `/login?next=${encodeURIComponent(invitationPath)}`;

  const companyForm = useForm<RegisterCompanyInput>({
    resolver: zodResolver(registerCompanySchema),
    defaultValues: {
      companyName: '',
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const inviteForm = useForm<AcceptInvitationInput>({
    resolver: zodResolver(acceptInvitationSchema),
    defaultValues: { firstName: '', lastName: '', password: '', confirmPassword: '' },
  });

  const redirectToApp = () => {
    toast.success('Bienvenido a Unyx ERP');
    router.push('/operations/dashboard');
  };

  const onRegisterCompany = companyForm.handleSubmit((values) => {
    setGeneralError(null);
    registerCompany.mutate(
      {
        companyName: values.companyName,
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        password: values.password,
      },
      {
        onSuccess: redirectToApp,
        onError: (error) =>
          setGeneralError(
            getApiErrorMessage(error, 'No se pudo crear la empresa. Intenta de nuevo.')
          ),
      }
    );
  });

  const onAcceptInvitation = inviteForm.handleSubmit((values) => {
    if (!inviteToken) {
      return;
    }
    setGeneralError(null);
    acceptInvitation.mutate(
      {
        token: inviteToken,
        firstName: values.firstName,
        lastName: values.lastName,
        password: values.password,
      },
      {
        onSuccess: redirectToApp,
        onError: (error) =>
          setGeneralError(
            getApiErrorMessage(error, 'No se pudo aceptar la invitación. Intenta de nuevo.')
          ),
      }
    );
  });

  if (isInvite && invitation.isPending) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Validando invitación...
      </div>
    );
  }

  if (isInvite && invitation.isError) {
    const axiosError = invitation.error as AxiosError;
    return (
      <div>
        <h1 className="mb-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900">
          Invitación no válida
        </h1>
        <p className="mb-6 text-[14px] leading-relaxed text-slate-500">
          {getApiErrorMessage(
            axiosError,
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

  if (isInvite && invitation.data?.data.accountExists) {
    return (
      <div>
        <h1 className="mb-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900">
          Ya tienes una cuenta
        </h1>
        <p className="mb-6 text-[14px] leading-relaxed text-slate-500">
          La invitación a <strong>{invitation.data.data.companyName}</strong> es para{' '}
          <strong>{invitation.data.data.email}</strong>. Inicia sesión con esa cuenta para
          aceptarla y unirte al espacio de trabajo.
        </p>
        <Link
          href={loginToAcceptPath}
          className="inline-flex h-[46px] items-center justify-center rounded-lg bg-unyx-700 px-5 text-[14px] font-medium text-white transition-colors hover:bg-unyx-800"
        >
          Iniciar sesión para aceptar
        </Link>
        <p className="pt-5 text-[13px] text-slate-500">
          ¿La invitación es para otra persona? Comparte el enlace original con el correo
          correspondiente.
        </p>
      </div>
    );
  }

  const isPending = isInvite ? acceptInvitation.isPending : registerCompany.isPending;

  return (
    <div>
      <div className="mb-8">
        <h1 className="mb-2 text-[28px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[30px]">
          {isInvite ? 'Únete a tu equipo' : 'Crea tu empresa'}
        </h1>
        <p className="text-[14px] font-normal leading-relaxed text-slate-500">
          {isInvite
            ? 'Completa tus datos para aceptar la invitación y acceder al espacio de trabajo.'
            : 'Configura tu espacio de trabajo y empieza a operar con Unyx ERP.'}
        </p>
      </div>

      {isInvite && invitation.data && (
        <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <div className="flex items-center gap-2 font-medium text-slate-900">
            <Building2 className="h-4 w-4" />
            {invitation.data.data.companyName}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
            <Mail className="h-3.5 w-3.5" />
            {invitation.data.data.email} · {ROLE_LABELS[invitation.data.data.role]}
          </div>
        </div>
      )}

      <form
        onSubmit={isInvite ? onAcceptInvitation : onRegisterCompany}
        className="space-y-4"
        noValidate
      >
        {!isInvite && (
          <div className="space-y-1.5">
            <FieldLabel htmlFor="companyName">Nombre de la empresa</FieldLabel>
            <Input
              id="companyName"
              placeholder="Mi Empresa S.A."
              aria-invalid={Boolean(companyForm.formState.errors.companyName)}
              {...companyForm.register('companyName')}
            />
            <FieldError message={companyForm.formState.errors.companyName?.message} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="firstName">Nombre</FieldLabel>
            <Input
              id="firstName"
              placeholder="Nombre"
              aria-invalid={Boolean(
                isInvite
                  ? inviteForm.formState.errors.firstName
                  : companyForm.formState.errors.firstName
              )}
              {...(isInvite ? inviteForm.register('firstName') : companyForm.register('firstName'))}
            />
            <FieldError
              message={
                isInvite
                  ? inviteForm.formState.errors.firstName?.message
                  : companyForm.formState.errors.firstName?.message
              }
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="lastName">Apellido</FieldLabel>
            <Input
              id="lastName"
              placeholder="Apellido"
              aria-invalid={Boolean(
                isInvite
                  ? inviteForm.formState.errors.lastName
                  : companyForm.formState.errors.lastName
              )}
              {...(isInvite ? inviteForm.register('lastName') : companyForm.register('lastName'))}
            />
            <FieldError
              message={
                isInvite
                  ? inviteForm.formState.errors.lastName?.message
                  : companyForm.formState.errors.lastName?.message
              }
            />
          </div>
        </div>

        {!isInvite && (
          <div className="space-y-1.5">
            <FieldLabel htmlFor="email">Correo electrónico</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="nombre@empresa.com"
              aria-invalid={Boolean(companyForm.formState.errors.email)}
              {...companyForm.register('email')}
            />
            <FieldError message={companyForm.formState.errors.email?.message} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="password">Contraseña</FieldLabel>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              aria-invalid={Boolean(
                isInvite
                  ? inviteForm.formState.errors.password
                  : companyForm.formState.errors.password
              )}
              {...(isInvite ? inviteForm.register('password') : companyForm.register('password'))}
            />
            <FieldError
              message={
                isInvite
                  ? inviteForm.formState.errors.password?.message
                  : companyForm.formState.errors.password?.message
              }
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="confirmPassword">Confirmar contraseña</FieldLabel>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              aria-invalid={Boolean(
                isInvite
                  ? inviteForm.formState.errors.confirmPassword
                  : companyForm.formState.errors.confirmPassword
              )}
              {...(isInvite
                ? inviteForm.register('confirmPassword')
                : companyForm.register('confirmPassword'))}
            />
            <FieldError
              message={
                isInvite
                  ? inviteForm.formState.errors.confirmPassword?.message
                  : companyForm.formState.errors.confirmPassword?.message
              }
            />
          </div>
        </div>

        {generalError && (
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-rose-600">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
            <span>{generalError}</span>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={isPending}
            className={cn(
              'group flex h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-unyx-700 text-[15px] font-medium text-white shadow-sm transition-all duration-150 hover:bg-unyx-800 hover:shadow active:scale-[0.99] active:bg-unyx-900 focus:outline-none focus:ring-2 focus:ring-unyx-700 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-80'
            )}
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isInvite ? 'Aceptando invitación...' : 'Creando empresa...'}</span>
              </>
            ) : (
              <>
                <User className="h-4 w-4" />
                <span>{isInvite ? 'Aceptar invitación' : 'Crear empresa'}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 pt-2 text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span className="text-[12px] font-normal tracking-tight text-slate-500">
            Espacio seguro multiempresa administrado por UNYX
          </span>
        </div>

        <p className="pt-2 text-center text-[13px] text-slate-500">
          ¿Ya tienes cuenta?{' '}
          <Link href="/login" className="font-medium text-unyx-700 hover:underline">
            Inicia sesión
          </Link>
        </p>
      </form>
    </div>
  );
}
