import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  AuthResponse,
  InvitationInfo,
  MeResponse,
} from '../types/auth-types';

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface RegisterPayload {
  companyName: string;
  companySlug?: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface AcceptInvitationPayload {
  token: string;
  firstName?: string;
  lastName?: string;
  password?: string;
}

export interface CreateWorkspacePayload {
  companyName: string;
  companySlug?: string;
}

export const authApi = {
  login: async (input: LoginPayload) => {
    const response = await apiClient.post<ApiResponse<AuthResponse>>('/api/v1/auth/login', input);
    return response.data;
  },

  register: async (input: RegisterPayload) => {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(
      '/api/v1/auth/register',
      input
    );
    return response.data;
  },

  acceptInvitation: async (input: AcceptInvitationPayload) => {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(
      '/api/v1/auth/accept-invitation',
      input
    );
    return response.data;
  },

  invitationInfo: async (token: string) => {
    const response = await apiClient.get<ApiResponse<InvitationInfo>>(
      `/api/v1/auth/invitation/${encodeURIComponent(token)}`
    );
    return response.data;
  },

  refresh: async () => {
    const response = await apiClient.post<ApiResponse<AuthResponse>>('/api/v1/auth/refresh');
    return response.data;
  },

  logout: async () => {
    const response = await apiClient.post<ApiResponse<{ message: string }>>('/api/v1/auth/logout');
    return response.data;
  },

  me: async () => {
    const response = await apiClient.get<ApiResponse<MeResponse>>('/api/v1/auth/me');
    return response.data;
  },

  switchCompany: async (companyId: string) => {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(
      '/api/v1/auth/switch-company',
      { companyId }
    );
    return response.data;
  },

  createWorkspace: async (input: CreateWorkspacePayload) => {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(
      '/api/v1/auth/workspaces',
      input
    );
    return response.data;
  },
};
