import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  AddWorkspaceMemberPayload,
  CreateTeamUserPayload,
  TeamUser,
  UpdateTeamUserPayload,
} from '../types/team-types';

export const teamApi = {
  listUsers: async () => {
    const response = await apiClient.get<ApiResponse<TeamUser[]>>('/api/v1/users');
    return response.data;
  },

  createUser: async (input: CreateTeamUserPayload) => {
    const response = await apiClient.post<ApiResponse<TeamUser>>('/api/v1/users', input);
    return response.data;
  },

  updateUser: async (userId: string, input: UpdateTeamUserPayload) => {
    const response = await apiClient.patch<ApiResponse<TeamUser>>(
      `/api/v1/users/${encodeURIComponent(userId)}`,
      input
    );
    return response.data;
  },

  addWorkspaceMember: async ({ companyId, ...payload }: AddWorkspaceMemberPayload) => {
    const response = await apiClient.post<ApiResponse<{ membershipId: string; userId: string }>>(
      `/api/v1/companies/${encodeURIComponent(companyId)}/members`,
      payload
    );
    return response.data;
  },

  removeWorkspaceMember: async (companyId: string, userId: string) => {
    const response = await apiClient.delete<ApiResponse<{ companyId: string; userId: string }>>(
      `/api/v1/companies/${encodeURIComponent(companyId)}/members/${encodeURIComponent(userId)}`
    );
    return response.data;
  },
};
