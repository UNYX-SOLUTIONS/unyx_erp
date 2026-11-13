'use client';

import { useQuery } from '@tanstack/react-query';
import { listCatalogs } from '../api/catalogs.api';

export function useCatalogs(active: 'all' | boolean = 'all') {
  return useQuery({
    queryKey: ['catalogs', active],
    queryFn: () => listCatalogs({ active }),
    staleTime: 60_000,
  });
}
