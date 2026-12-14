import type {
  MentorshipSession,
  SessionStatus,
  Slot,
} from '../types/session.types';

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** Hours before the start when cancelling, confirming and declining close. */
export const SESSION_CUTOFF_HOURS = 2;

/** How far ahead a session can be booked; matches the backend's limit. */
export const BOOKING_HORIZON_DAYS = 60;

export function getLocalTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});
const fullDayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});
const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
});

export function formatDay(iso: string): string {
  return dayFormatter.format(new Date(iso));
}

export function formatFullDay(iso: string): string {
  return fullDayFormatter.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return timeFormatter.format(new Date(iso));
}

export function formatTimeRange(startIso: string, endIso: string): string {
  return `${formatTime(startIso)} – ${formatTime(endIso)}`;
}

/** Local calendar date as YYYY-MM-DD, used to group slots by day. */
export function toLocalDateKey(iso: string): string {
  const date = new Date(iso);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Slots grouped by local day, both in chronological order. */
export function groupSlotsByDay(slots: Slot[]): [string, Slot[]][] {
  const groups = new Map<string, Slot[]>();
  for (const slot of slots) {
    const key = toLocalDateKey(slot.startAt);
    const group = groups.get(key);
    if (group) {
      group.push(slot);
    } else {
      groups.set(key, [slot]);
    }
  }
  return [...groups.entries()];
}

export function canCancel(
  session: MentorshipSession,
  nowMs: number = Date.now(),
): boolean {
  return (
    (session.status === 'PENDING' || session.status === 'CONFIRMED') &&
    nowMs < new Date(session.cancellableUntil).getTime()
  );
}

export type SessionTab = 'upcoming' | 'pending' | 'past';

export function getSessionTab(status: SessionStatus): SessionTab {
  if (status === 'CONFIRMED') return 'upcoming';
  if (status === 'PENDING') return 'pending';
  return 'past';
}

export const STATUS_BADGES: Record<
  SessionStatus,
  { label: string; variant: 'primary' | 'success' | 'warning' | 'default' }
> = {
  PENDING: { label: 'Awaiting approval', variant: 'warning' },
  CONFIRMED: { label: 'Confirmed', variant: 'success' },
  COMPLETED: { label: 'Completed', variant: 'primary' },
  DECLINED: { label: 'Declined', variant: 'default' },
  CANCELLED: { label: 'Cancelled', variant: 'default' },
  EXPIRED: { label: 'Expired', variant: 'default' },
};
