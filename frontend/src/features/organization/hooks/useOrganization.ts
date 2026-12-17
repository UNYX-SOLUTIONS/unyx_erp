'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { organizationApi } from '../api/organization-api';
import type {
  CreateBranchPayload,
  CreateEmployeePayload,
  CreateLicensePayload,
  UpdateEmployeePayload,
  UpdateLicensePayload,
} from '../types/organization-types';

const BRANCHES_KEY = ['branches'];
const EMPLOYEES_KEY = ['employees'];
const LICENSE_KEY = ['current-license'];

export function useBranches(params?: { search?: string; isActive?: boolean }) {
  return useQuery({
    queryKey: [...BRANCHES_KEY, params ?? {}],
    queryFn: async () => (await organizationApi.listBranches(params)).data,
  });
}

export function useCreateBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBranchPayload) => organizationApi.createBranch(input),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: BRANCHES_KEY });
      toast.success(`Rama "${response.data.name}" creada correctamente`);
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo crear la rama'));
    },
  });
}

export function useDeleteBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => organizationApi.deleteBranch(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: BRANCHES_KEY });
      toast.success('Rama eliminada');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo eliminar la rama'));
    },
  });
}

export function useEmployees(params?: { branchId?: string; search?: string; isActive?: boolean }) {
  return useQuery({
    queryKey: [...EMPLOYEES_KEY, params ?? {}],
    queryFn: async () => (await organizationApi.listEmployees(params)).data,
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEmployeePayload) => organizationApi.createEmployee(input),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      void queryClient.invalidateQueries({ queryKey: BRANCHES_KEY });
      toast.success(
        `Empleado "${response.data.firstName} ${response.data.lastName}" asignado a ${response.data.branch.name}`
      );
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo crear el empleado'));
    },
  });
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateEmployeePayload }) =>
      organizationApi.updateEmployee(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      void queryClient.invalidateQueries({ queryKey: BRANCHES_KEY });
      toast.success('Empleado actualizado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar el empleado'));
    },
  });
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => organizationApi.deleteEmployee(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      void queryClient.invalidateQueries({ queryKey: BRANCHES_KEY });
      toast.success('Empleado eliminado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo eliminar el empleado'));
    },
  });
}

export function useCurrentLicense() {
  return useQuery({
    queryKey: LICENSE_KEY,
    queryFn: async () => (await organizationApi.getCurrentLicense()).data,
  });
}

export function useCreateLicense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateLicensePayload) => organizationApi.createLicense(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: LICENSE_KEY });
      toast.success('Licencia asignada correctamente');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo asignar la licencia'));
    },
  });
}

export function useUpdateLicense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateLicensePayload }) =>
      organizationApi.updateLicense(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: LICENSE_KEY });
      toast.success('Licencia actualizada');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar la licencia'));
    },
  });
}
