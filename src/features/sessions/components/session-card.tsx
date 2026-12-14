import { useState } from 'react';
import { Link } from 'react-router';
import { Calendar, Check, Clock, Video, X } from 'lucide-react';

import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { buttonClassName } from '@/components/button-styles';
import { Card } from '@/components/card';
import { useToast } from '@/hooks/use-toast';
import { ROUTES } from '@/routes/paths';
import { useUpdateSession } from '../hooks/use-sessions';
import type { SessionAction } from '../api/sessions.api';
import type { MentorshipSession } from '../types/session.types';
import {
  SESSION_CUTOFF_HOURS,
  STATUS_BADGES,
  canCancel,
  formatFullDay,
  formatTime,
  formatTimeRange,
} from '../utils/session-format';

const ACTION_SUCCESS: Record<SessionAction, string> = {
  confirm: 'Session confirmed. The mentee has been notified.',
  decline: 'Request declined.',
  cancel: 'Session cancelled.',
};

export interface SessionCardProps {
  session: MentorshipSession;
  currentUserId: string;
}

export function SessionCard({ session, currentUserId }: SessionCardProps) {
  const toast = useToast();
  const updateMutation = useUpdateSession();
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const isMentor = session.mentor.userId === currentUserId;
  const other = isMentor ? session.mentee : session.mentor;
  const badge = STATUS_BADGES[session.status];
  const cancellable = canCancel(session);
  const isActive =
    session.status === 'PENDING' || session.status === 'CONFIRMED';

  const runAction = (action: SessionAction) => {
    updateMutation.mutate(
      { id: session.id, action },
      {
        onSuccess: () => {
          setConfirmingCancel(false);
          toast.success(ACTION_SUCCESS[action]);
        },
        onError: (error) => {
          setConfirmingCancel(false);
          toast.error(error.message || 'Something went wrong. Please retry.');
        },
      },
    );
  };

  const pendingAction = updateMutation.isPending
    ? updateMutation.variables?.action
    : undefined;

  return (
    <Card
      className={
        session.status === 'CONFIRMED'
          ? 'border-teal-200/90 bg-gradient-to-br from-teal-50/30 via-white to-white p-6 shadow-xs'
          : 'p-6'
      }
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4 min-w-0">
          <Avatar
            name={other.name}
            src={other.avatarUrl ?? undefined}
            size="lg"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={badge.variant} size="sm">
                {badge.label}
              </Badge>
              <span className="text-xs text-slate-400">
                {isMentor ? 'You are mentoring' : 'You are the mentee'}
              </span>
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900 break-words">
              {session.topic}
            </h3>
            <p className="mt-0.5 text-xs font-semibold text-teal-700">
              with {other.name}
              {!isMentor && ` · ${session.mentor.headline}`}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5 font-medium">
                <Calendar
                  className="h-3.5 w-3.5 text-teal-700"
                  aria-hidden="true"
                />
                {formatFullDay(session.startAt)}
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <Clock
                  className="h-3.5 w-3.5 text-teal-700"
                  aria-hidden="true"
                />
                {formatTimeRange(session.startAt, session.endAt)} (
                {session.durationMinutes} min)
              </span>
            </div>

            {isMentor && session.notes && (
              <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                {session.notes}
              </p>
            )}

            {isActive && (
              <p className="mt-3 text-[11px] text-slate-500">
                {session.status === 'PENDING' && isMentor
                  ? `Respond by ${formatFullDay(session.cancellableUntil)}, ${formatTime(session.cancellableUntil)}, or the request expires.`
                  : session.status === 'PENDING'
                    ? `Waiting for ${session.mentor.name.split(' ')[0]} to respond. The request expires ${SESSION_CUTOFF_HOURS} hours before the start.`
                    : cancellable
                      ? `You can cancel until ${formatFullDay(session.cancellableUntil)}, ${formatTime(session.cancellableUntil)}.`
                      : `Cancelling closes ${SESSION_CUTOFF_HOURS} hours before the start.`}
              </p>
            )}
          </div>
        </div>

        {isActive && (
          <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4 lg:shrink-0 lg:border-t-0 lg:pt-0">
            {session.status === 'PENDING' && isMentor && !confirmingCancel && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                  loading={pendingAction === 'confirm'}
                  disabled={updateMutation.isPending || !cancellable}
                  onClick={() => runAction('confirm')}
                >
                  Accept
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<X className="h-4 w-4" aria-hidden="true" />}
                  loading={pendingAction === 'decline'}
                  disabled={updateMutation.isPending || !cancellable}
                  onClick={() => runAction('decline')}
                >
                  Decline
                </Button>
              </>
            )}

            {session.status === 'CONFIRMED' &&
              session.meetingId &&
              !confirmingCancel && (
                <Link
                  to={ROUTES.MEETING_ROOM(session.meetingId)}
                  className={buttonClassName({
                    variant: 'primary',
                    size: 'sm',
                  })}
                >
                  <Video className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Join meeting
                </Link>
              )}

            {/* Mentors decline pending requests instead of cancelling them. */}
            {!(session.status === 'PENDING' && isMentor) &&
              (confirmingCancel ? (
                <>
                  <span className="text-xs font-medium text-slate-700">
                    {session.status === 'PENDING'
                      ? 'Withdraw this request?'
                      : 'Cancel this session?'}
                  </span>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={pendingAction === 'cancel'}
                    onClick={() => runAction('cancel')}
                  >
                    Yes, cancel
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={updateMutation.isPending}
                    onClick={() => setConfirmingCancel(false)}
                  >
                    Keep it
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!cancellable}
                  onClick={() => setConfirmingCancel(true)}
                  className="text-slate-500 hover:text-red-700"
                >
                  {session.status === 'PENDING'
                    ? 'Withdraw request'
                    : 'Cancel session'}
                </Button>
              ))}
          </div>
        )}
      </div>
    </Card>
  );
}
