import type { SessionDuration } from '../types/session.types';

export const sessionsQueryKeys = {
  all: ['sessions'] as const,
  list: () => [...sessionsQueryKeys.all, 'list'] as const,
  slots: (mentorId: string, duration: SessionDuration, from: string) =>
    [...sessionsQueryKeys.all, 'slots', mentorId, duration, from] as const,
  myAvailability: () => [...sessionsQueryKeys.all, 'my-availability'] as const,
};
