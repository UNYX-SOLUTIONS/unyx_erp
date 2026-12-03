'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { authApi } from '@/features/auth/api/auth-api';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { getApiErrorMessage } from '@/lib/utils';
import type {
  CreateInvoicePayload,
  InvoiceListParams,
  SubscriptionStatus,
  UpdateInvoicePayload,
} from '@/features/billing/types/billing-types';
import { platformApi } from '../api/platform-api';
import type {
  CreatePlanPayload,
  PlatformAuditParams,
  PlatformCompaniesParams,
  UpdateCompanyPayload,
  UpdatePlanPayload,
} from '../types/platform-types';

const COMPANIES_KEY = ['platform', 'companies'] as const;
const PLANS_KEY = ['platform', 'plans'] as const;
const AUDIT_KEY = ['platform', 'audit'] as const;

export function usePlatformCompanies(params: PlatformCompaniesParams) {
  return useQuery({
    queryKey: [...COMPANIES_KEY, params],
    queryFn: () => platformApi.listCompanies(params),
    placeholderData: (previous) => previous,
  });
}

export function usePlatformCompany(companyId: string) {
  return useQuery({
    queryKey: ['platform', 'company', companyId],
    queryFn: () => platformApi.getCompany(companyId),
    enabled: Boolean(companyId),
  });
}

export function useUpdateCompany(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateCompanyPayload) => platformApi.updateCompany(companyId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: COMPANIES_KEY });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'company', companyId] });
      void queryClient.invalidateQueries({ queryKey: AUDIT_KEY });
      toast.success('Empresa actualizada');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar la empresa'));
    },
  });
}

export function usePlatformPlans(includeInactive = false) {
  return useQuery({
    queryKey: [...PLANS_KEY, includeInactive],
    queryFn: () => platformApi.listPlans(includeInactive),
  });
}

export function useCreatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePlanPayload) => platformApi.createPlan(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANS_KEY });
      toast.success('Plan creado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo crear el plan'));
    },
  });
}

export function useUpdatePlan(planId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdatePlanPayload) => platformApi.updatePlan(planId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANS_KEY });
      toast.success('Plan actualizado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar el plan'));
    },
  });
}

export function useCompanyInvoices(
  companyId: string,
  params: InvoiceListParams = {},
  enabled = true
) {
  return useQuery({
    queryKey: ['platform', 'company', companyId, 'invoices', params],
    queryFn: () => platformApi.listCompanyInvoices(companyId, params),
    enabled: Boolean(companyId) && enabled,
  });
}

export function useCreateCompanyInvoice(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvoicePayload) =>
      platformApi.createCompanyInvoice(companyId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['platform', 'company', companyId, 'invoices'],
      });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'company', companyId] });
      void queryClient.invalidateQueries({ queryKey: AUDIT_KEY });
      toast.success('Factura creada');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo crear la factura'));
    },
  });
}

export function useUpdateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      invoiceId,
      input,
    }: {
      invoiceId: string;
      input: UpdateInvoicePayload;
    }) => platformApi.updateInvoice(invoiceId, input),
    onSuccess: (response) => {
      const companyId = response.data.companyId;
      void queryClient.invalidateQueries({
        queryKey: ['platform', 'company', companyId, 'invoices'],
      });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'company', companyId] });
      void queryClient.invalidateQueries({ queryKey: AUDIT_KEY });
      toast.success('Factura actualizada');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar la factura'));
    },
  });
}

export function useCompanySubscription(companyId: string, enabled = true) {
  return useQuery({
    queryKey: ['platform', 'company', companyId, 'subscription'],
    queryFn: () => platformApi.getCompanySubscription(companyId),
    enabled: Boolean(companyId) && enabled,
  });
}

export function useUpdateCompanySubscription(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      status?: SubscriptionStatus;
      cancelAtPeriodEnd?: boolean;
      currentPeriodStart?: string;
      currentPeriodEnd?: string;
    }) => platformApi.updateCompanySubscription(companyId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['platform', 'company', companyId, 'subscription'],
      });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'company', companyId] });
      toast.success('Suscripción actualizada');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar la suscripción'));
    },
  });
}

export function useRunBilling() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => platformApi.runBilling(),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['platform'] });
      const { recurring, dunning } = response.data;
      toast.success(
        `Facturación ejecutada: ${recurring.invoicesCreated} facturas, ${dunning.remindersSent} recordatorios`
      );
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo ejecutar la facturación'));
    },
  });
}

export function usePlatformAudit(params: PlatformAuditParams) {
  return useQuery({
    queryKey: [...AUDIT_KEY, params],
    queryFn: () => platformApi.listAuditLogs(params),
    placeholderData: (previous) => previous,
  });
}

export function useStartImpersonation() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: ({ companyId, userId }: { companyId: string; userId?: string }) =>
      platformApi.impersonate(companyId, userId),
    onSuccess: (response) => {
      const {
        user,
        company,
        permissions,
        tokens,
        memberships,
        activeMembershipId,
        platformAdmin,
        impersonation,
      } = response.data;
      setSession(
        user,
        company,
        permissions,
        tokens,
        memberships,
        activeMembershipId,
        platformAdmin,
        impersonation
      );
      queryClient.clear();
      toast.success('Sesión de impersonación iniciada');
      router.push('/operations/dashboard');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo iniciar la impersonación'));
    },
  });
}

export function useEndImpersonation() {
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: () => platformApi.endImpersonation(),
    onSuccess: async () => {
      try {
        const response = await authApi.refresh();
        const {
          user,
          company,
          permissions,
          tokens,
          memberships,
          activeMembershipId,
          platformAdmin,
          impersonation,
        } = response.data;
        setSession(
          user,
          company,
          permissions,
          tokens,
          memberships,
          activeMembershipId,
          platformAdmin,
          impersonation
        );
        queryClient.clear();
        toast.success('Sesión de impersonación finalizada');
        router.push('/platform');
      } catch {
        clearSession();
        queryClient.clear();
        router.push('/login');
      }
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo finalizar la impersonación'));
    },
  });
}
