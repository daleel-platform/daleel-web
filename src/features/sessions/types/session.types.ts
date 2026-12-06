export type SessionStatus =
  'PENDING' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED';

export type SessionDuration = 30 | 60;

export interface SessionMentor {
  /** Mentor profile id */
  id: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  headline: string;
}

export interface SessionMentee {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface MentorshipSession {
  id: string;
  status: SessionStatus;
  startAt: string;
  endAt: string;
  durationMinutes: SessionDuration;
  topic: string;
  notes: string | null;
  mentor: SessionMentor;
  mentee: SessionMentee;
  meetingId: string | null;
  /** Last moment to cancel, confirm or decline; pending requests expire then. */
  cancellableUntil: string;
  cancelledById: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface CreateSessionDto {
  mentorId: string;
  startAt: string;
  durationMinutes: SessionDuration;
  topic: string;
  notes?: string;
}

export interface Slot {
  startAt: string;
  endAt: string;
}

export interface SlotsResponse {
  duration: SessionDuration;
  timezone: string;
  slots: Slot[];
}

export interface AvailabilityWindow {
  /** 0 = Sunday … 6 = Saturday */
  dayOfWeek: number;
  /** HH:mm in the availability timezone */
  startTime: string;
  /** HH:mm, up to 24:00 */
  endTime: string;
}

export interface Availability {
  timezone: string;
  windows: AvailabilityWindow[];
}
