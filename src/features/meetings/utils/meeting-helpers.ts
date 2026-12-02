import type {
  Meeting,
  MeetingParticipant,
} from '@/features/meetings/types/meeting.types';

export const MEETING_EARLY_JOIN_MINUTES = 30;
export const MEETING_LATE_GRACE_MINUTES = 60;

export type JoinWindowState = 'open' | 'cancelled' | 'too-early' | 'expired';

export interface JoinWindowInfo {
  state: JoinWindowState;
  windowStart: Date | null;
  windowEnd: Date | null;
}

export function getOtherMeetingParticipant(
  meeting: Meeting,
  currentUserId: string | undefined,
): MeetingParticipant {
  if (currentUserId && meeting.participant1Id === currentUserId) {
    return meeting.participant2;
  }
  if (currentUserId && meeting.participant2Id === currentUserId) {
    return meeting.participant1;
  }
  return meeting.participant2;
}

export function getJoinWindowInfo(
  meeting: Pick<Meeting, 'status' | 'scheduledStartAt' | 'scheduledEndAt'>,
  nowMs: number = Date.now(),
): JoinWindowInfo {
  if (meeting.status === 'CANCELLED') {
    return {
      state: 'cancelled',
      windowStart: null,
      windowEnd: null,
    };
  }

  if (!meeting.scheduledStartAt || !meeting.scheduledEndAt) {
    return {
      state: 'open',
      windowStart: null,
      windowEnd: null,
    };
  }

  const startMs = new Date(meeting.scheduledStartAt).getTime();
  const endMs = new Date(meeting.scheduledEndAt).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return {
      state: 'open',
      windowStart: null,
      windowEnd: null,
    };
  }

  const windowStart = new Date(startMs - MEETING_EARLY_JOIN_MINUTES * 60_000);
  const windowEnd = new Date(endMs + MEETING_LATE_GRACE_MINUTES * 60_000);

  if (nowMs < windowStart.getTime()) {
    return { state: 'too-early', windowStart, windowEnd };
  }

  if (nowMs > windowEnd.getTime()) {
    return { state: 'expired', windowStart, windowEnd };
  }

  return { state: 'open', windowStart, windowEnd };
}

export function formatMeetingDateTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatMeetingWindow(
  scheduledStartAt: string | null,
  scheduledEndAt: string | null,
): string {
  if (!scheduledStartAt || !scheduledEndAt) {
    return 'Ad-hoc (join anytime)';
  }

  const start = new Date(scheduledStartAt);
  const end = new Date(scheduledEndAt);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Scheduled';
  }

  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (sameDay) {
    const datePart = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(start);
    const timeFormatter = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${datePart} · ${timeFormatter.format(start)} – ${timeFormatter.format(end)}`;
  }

  return `${formatMeetingDateTime(start)} – ${formatMeetingDateTime(end)}`;
}
