import type {
  DispatchStatus,
  LogisticsProfile,
} from '../types/logistics.types';

export const LOGISTICS_PROFILE_STORAGE_KEY = 'unyx-logistics-profile';

export function displayDispatchStatus(
  status: DispatchStatus,
  profile: LogisticsProfile
): DispatchStatus {
  if (status === 'HANDED_OVER') {
    return profile === 'warehouse' ? 'DELIVERED' : 'TO_PICK';
  }
  return status;
}
