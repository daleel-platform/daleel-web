import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMyAvailability, updateMyAvailability } from '../api/sessions.api';
import type { Availability } from '../types/session.types';
import { sessionsQueryKeys } from './query-keys';

export function useMyAvailability() {
  return useQuery<Availability, Error>({
    queryKey: sessionsQueryKeys.myAvailability(),
    queryFn: getMyAvailability,
  });
}

export function useUpdateAvailability() {
  const queryClient = useQueryClient();

  return useMutation<Availability, Error, Availability>({
    mutationFn: updateMyAvailability,
    onSuccess: (saved) => {
      queryClient.setQueryData(sessionsQueryKeys.myAvailability(), saved);
    },
  });
}
