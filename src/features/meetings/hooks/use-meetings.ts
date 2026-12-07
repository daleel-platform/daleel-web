import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import {
  createMeeting,
  getMeeting,
  joinMeeting,
  listMeetings,
} from '@/features/meetings/api/meetings.api';
import type {
  CreateMeetingPayload,
  JoinMeetingResponse,
  Meeting,
} from '@/features/meetings/types/meeting.types';

export const meetingsKeys = {
  all: ['meetings'] as const,
  list: () => [...meetingsKeys.all, 'list'] as const,
  detail: (id: string) => [...meetingsKeys.all, 'detail', id] as const,
};

export function useMeetings(): UseQueryResult<Meeting[], Error> {
  return useQuery<Meeting[], Error>({
    queryKey: meetingsKeys.list(),
    queryFn: listMeetings,
    staleTime: 15 * 1000,
  });
}

export function useMeeting(
  id: string | undefined,
): UseQueryResult<Meeting, Error> {
  return useQuery<Meeting, Error>({
    queryKey: meetingsKeys.detail(id ?? ''),
    queryFn: () => getMeeting(id!),
    enabled: Boolean(id),
    staleTime: 10 * 1000,
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.statusCode === 401 ||
          error.statusCode === 403 ||
          error.statusCode === 404)
      ) {
        return false;
      }
      return failureCount < 2;
    },
  });
}

export function useCreateMeeting(): UseMutationResult<
  Meeting,
  Error,
  CreateMeetingPayload
> {
  const queryClient = useQueryClient();

  return useMutation<Meeting, Error, CreateMeetingPayload>({
    mutationFn: (payload) => createMeeting(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<Meeting[]>(meetingsKeys.list(), (oldData) => {
        if (!oldData) return [created];
        if (oldData.some((m) => m.id === created.id)) return oldData;
        return [created, ...oldData];
      });
      void queryClient.invalidateQueries({ queryKey: meetingsKeys.list() });
    },
  });
}

export function useJoinMeeting(): UseMutationResult<
  JoinMeetingResponse,
  Error,
  string
> {
  const queryClient = useQueryClient();

  return useMutation<JoinMeetingResponse, Error, string>({
    mutationFn: (id) => joinMeeting(id),
    onSuccess: (data) => {
      queryClient.setQueryData<Meeting>(
        meetingsKeys.detail(data.meeting.id),
        data.meeting,
      );
      void queryClient.invalidateQueries({ queryKey: meetingsKeys.list() });
    },
  });
}
