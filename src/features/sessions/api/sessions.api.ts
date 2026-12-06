import { apiClient } from '@/api/client';
import type {
  Availability,
  CreateSessionDto,
  MentorshipSession,
  SessionDuration,
  SlotsResponse,
} from '../types/session.types';

export type SessionAction = 'confirm' | 'decline' | 'cancel';

export function listSessions(): Promise<MentorshipSession[]> {
  return apiClient.get<MentorshipSession[]>('/sessions');
}

export function requestSession(
  dto: CreateSessionDto,
): Promise<MentorshipSession> {
  return apiClient.post<MentorshipSession>('/sessions', dto);
}

export function updateSession(
  id: string,
  action: SessionAction,
): Promise<MentorshipSession> {
  return apiClient.patch<MentorshipSession>(`/sessions/${id}/${action}`);
}

export function getMentorSlots(
  mentorId: string,
  duration: SessionDuration,
  from: string,
  to: string,
): Promise<SlotsResponse> {
  return apiClient.get<SlotsResponse>(`/mentors/${mentorId}/slots`, {
    params: { duration, from, to },
  });
}

export function getMyAvailability(): Promise<Availability> {
  return apiClient.get<Availability>('/mentors/me/availability');
}

export function updateMyAvailability(
  availability: Availability,
): Promise<Availability> {
  return apiClient.put<Availability>('/mentors/me/availability', availability);
}
