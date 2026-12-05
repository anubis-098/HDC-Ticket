import { useQuery } from '@tanstack/react-query';
import { ItApiError, request } from '@/features/it/api';
import type { ItUser } from '@/features/it/types';

export const userSessionKey = ['tracking-user'];
export const userRequest = <T,>(path: string, init?: RequestInit) => request<T>(path, init, 'user');
export const userImageUrl = (id: string) => `/api/v1/user/images/${id}`;

export function useUserSession() {
  return useQuery({
    queryKey: userSessionKey,
    queryFn: async () => {
      try {
        return await userRequest<{ user: ItUser; centrallyManaged?: boolean }>('/auth/me');
      } catch (error) {
        if (error instanceof ItApiError && error.status === 401) return null;
        throw error;
      }
    },
    retry: false,
    staleTime: 30_000,
  });
}
