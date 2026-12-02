export type MeetingStatus = 'SCHEDULED' | 'ACTIVE' | 'CANCELLED';

export interface MeetingParticipant {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface MeetingCurrentUser {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface Meeting {
  id: string;
  roomName: string;
  participant1Id: string;
  participant2Id: string;
  participant1: MeetingParticipant;
  participant2: MeetingParticipant;
  status: MeetingStatus;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMeetingPayload {
  participantId: string;
  scheduledStartAt?: string | null;
  scheduledEndAt?: string | null;
}

export interface JoinMeetingResponse {
  token: string;
  livekitUrl: string;
  roomName: string;
  meeting: Meeting;
}

export interface MeetingJoinConfig {
  token: string;
  livekitUrl: string;
  roomName: string;
  meeting: Meeting;
  initialMuted: boolean;
  selectedAudioDeviceId: string;
  listenOnly: boolean;
}
