import { apiClient } from '@/api/client';
import type {
  CreateMeetingPayload,
  JoinMeetingResponse,
  Meeting,
} from '@/features/meetings/types/meeting.types';

export function listMeetings(): Promise<Meeting[]> {
  return apiClient.get<Meeting[]>('/meetings');
}

export function getMeeting(id: string): Promise<Meeting> {
  return apiClient.get<Meeting>(`/meetings/${id}`);
}

export function createMeeting(payload: CreateMeetingPayload): Promise<Meeting> {
  return apiClient.post<Meeting>('/meetings', payload);
}

export function joinMeeting(id: string): Promise<JoinMeetingResponse> {
  return apiClient.post<JoinMeetingResponse>(`/meetings/${id}/join`);
}
