import { useQuery } from '@tanstack/react-query';
import { getMentorSlots } from '../api/sessions.api';
import type { SessionDuration, SlotsResponse } from '../types/session.types';
import { sessionsQueryKeys } from './query-keys';

/** Slots for the next `days` days, starting at `from` (an ISO string). */
export function useMentorSlots(
  mentorId: string,
  duration: SessionDuration,
  from: string,
  days: number,
  enabled: boolean,
) {
  return useQuery<SlotsResponse, Error>({
    queryKey: sessionsQueryKeys.slots(mentorId, duration, from),
    queryFn: () => {
      const to = new Date(
        new Date(from).getTime() + days * 24 * 60 * 60 * 1000,
      ).toISOString();
      return getMentorSlots(mentorId, duration, from, to);
    },
    enabled: enabled && Boolean(mentorId),
    staleTime: 30 * 1000,
  });
}
