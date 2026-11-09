import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  CreateInvitationPayload,
  CreateInvitationResult,
  PendingInvitation,
  TeamUser,
} from '../types/team-types';

export const teamApi = {
  listUsers: async () => {
    const response = await apiClient.get<ApiResponse<TeamUser[]>>('/api/v1/users');
    return response.data;
  },

  listInvitations: async () => {
    const response = await apiClient.get<ApiResponse<PendingInvitation[]>>('/api/v1/invitations');
    return response.data;
  },

  createInvitation: async (input: CreateInvitationPayload) => {
    const response = await apiClient.post<ApiResponse<CreateInvitationResult>>(
      '/api/v1/invitations',
      input
    );
    return response.data;
  },

  revokeInvitation: async (id: string) => {
    const response = await apiClient.delete<ApiResponse<{ message: string }>>(
      `/api/v1/invitations/${id}`
    );
    return response.data;
  },
};
