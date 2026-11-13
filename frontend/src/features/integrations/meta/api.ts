import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type { MetaFeedCredentialsDto, MetaFeedStatusDto } from './types';

const BASE = '/api/v1/integrations/meta';

export const metaFeedApi = {
  status: async () => {
    const response = await apiClient.get<ApiResponse<MetaFeedStatusDto>>(
      `${BASE}/feed/status`
    );
    return response.data;
  },

  regenerate: async () => {
    const response = await apiClient.post<ApiResponse<MetaFeedStatusDto>>(
      `${BASE}/feed/regenerate`,
      undefined,
      { timeout: 120_000 }
    );
    return response.data;
  },

  rotateCredentials: async () => {
    const response = await apiClient.post<ApiResponse<MetaFeedCredentialsDto>>(
      `${BASE}/feed/credentials/rotate`
    );
    return response.data;
  },

  download: async () => {
    const response = await apiClient.get<Blob>(`${BASE}/feed/download`, {
      responseType: 'blob',
      timeout: 120_000,
    });
    return response.data;
  },
};
