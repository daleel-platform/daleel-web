import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  listSessions,
  requestSession,
  updateSession,
  type SessionAction,
} from '../api/sessions.api';
import type {
  CreateSessionDto,
  MentorshipSession,
} from '../types/session.types';
import { sessionsQueryKeys } from './query-keys';

export function useSessions() {
  return useQuery<MentorshipSession[], Error>({
    queryKey: sessionsQueryKeys.list(),
    queryFn: listSessions,
    staleTime: 30 * 1000,
  });
}

export function useRequestSession() {
  const queryClient = useQueryClient();

  return useMutation<MentorshipSession, Error, CreateSessionDto>({
    mutationFn: requestSession,
    onSettled: () => {
      // Refresh the list and every slot list; a 409 also means slots changed.
      void queryClient.invalidateQueries({ queryKey: sessionsQueryKeys.all });
    },
  });
}

export interface UpdateSessionParams {
  id: string;
  action: SessionAction;
}

export function useUpdateSession() {
  const queryClient = useQueryClient();

  return useMutation<MentorshipSession, Error, UpdateSessionParams>({
    mutationFn: ({ id, action }) => updateSession(id, action),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: sessionsQueryKeys.all });
      // Confirming or cancelling also changes the session's meeting.
      void queryClient.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}
