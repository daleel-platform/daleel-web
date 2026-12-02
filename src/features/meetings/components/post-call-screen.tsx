import { Link } from 'react-router';
import { ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { buttonClassName } from '@/components/button-styles';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/card';
import { DaleelLogo } from '@/components/logo';
import type { Meeting } from '@/features/meetings/types/meeting.types';
import {
  formatMeetingWindow,
  getJoinWindowInfo,
  getOtherMeetingParticipant,
} from '@/features/meetings/utils/meeting-helpers';
import { ROUTES } from '@/routes/paths';

export interface PostCallScreenProps {
  meeting: Meeting | undefined;
  currentUserId: string | undefined;
  onRejoin: () => void;
}

export function PostCallScreen({
  meeting,
  currentUserId,
  onRejoin,
}: PostCallScreenProps) {
  const windowInfo = meeting ? getJoinWindowInfo(meeting) : null;
  const canRejoin = windowInfo ? windowInfo.state === 'open' : true;
  const otherParticipant = meeting
    ? getOtherMeetingParticipant(meeting, currentUserId)
    : null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3.5">
          <Link to={ROUTES.MEETINGS} aria-label="Daleel Meetings">
            <DaleelLogo size="md" />
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-success-surface text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <CardTitle>You Left the Meeting</CardTitle>
            <CardDescription>
              {canRejoin
                ? 'Your audio and screen-share session has ended cleanly. You can rejoin while the meeting window remains open.'
                : 'Your session has ended and this meeting is no longer open for rejoining.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {meeting && otherParticipant && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-3.5 text-left">
                <Avatar
                  name={otherParticipant.name}
                  src={otherParticipant.avatarUrl ?? undefined}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    Meeting with {otherParticipant.name}
                  </p>
                  <p className="text-xs text-muted">
                    {formatMeetingWindow(
                      meeting.scheduledStartAt,
                      meeting.scheduledEndAt,
                    )}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-center">
              <Link
                to={ROUTES.MEETINGS}
                className={buttonClassName({
                  variant: canRejoin ? 'outline' : 'primary',
                  size: 'md',
                })}
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>Back to Meetings</span>
              </Link>

              {canRejoin && (
                <Button
                  variant="primary"
                  size="md"
                  onClick={onRejoin}
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                >
                  Rejoin Meeting
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
