import { useState } from 'react';
import { Link } from 'react-router';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Copy,
  Info,
  RefreshCw,
  UserPlus,
  Video,
} from 'lucide-react';

import { ApiError } from '@/api/errors';
import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { buttonClassName } from '@/components/button-styles';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/card';
import { TextInput } from '@/components/text-input';
import { useCurrentUser } from '@/features/auth/hooks/use-current-user';
import {
  useCreateMeeting,
  useMeetings,
} from '@/features/meetings/hooks/use-meetings';
import {
  createMeetingSchema,
  type CreateMeetingFormData,
} from '@/features/meetings/schemas/meetings.schemas';
import type {
  Meeting,
  MeetingStatus,
} from '@/features/meetings/types/meeting.types';
import {
  formatMeetingWindow,
  getJoinWindowInfo,
  getOtherMeetingParticipant,
} from '@/features/meetings/utils/meeting-helpers';
import { useToast } from '@/hooks/use-toast';
import { ROUTES } from '@/routes/paths';

const STATUS_BADGE_MAP: Record<
  MeetingStatus,
  { label: string; variant: 'primary' | 'success' | 'default' }
> = {
  SCHEDULED: { label: 'Scheduled', variant: 'primary' },
  ACTIVE: { label: 'Active', variant: 'success' },
  CANCELLED: { label: 'Cancelled', variant: 'default' },
};

function getWindowHint(meeting: Meeting): string | null {
  const windowInfo = getJoinWindowInfo(meeting);
  if (windowInfo.state === 'cancelled') {
    return 'This meeting has been cancelled.';
  }
  if (windowInfo.state === 'too-early' && windowInfo.windowStart) {
    return `Join opens 30 min prior (${windowInfo.windowStart.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })})`;
  }
  if (windowInfo.state === 'expired') {
    return 'Join window has expired.';
  }
  return null;
}

export function MeetingsListView() {
  const toast = useToast();
  const { data: currentUser } = useCurrentUser();
  const {
    data: meetings = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useMeetings();
  const createMeetingMutation = useCreateMeeting();
  const [copiedId, setCopiedId] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<CreateMeetingFormData>({
    resolver: zodResolver(createMeetingSchema),
    mode: 'onTouched',
    defaultValues: {
      participantId: '',
      scheduledStartAt: '',
      scheduledEndAt: '',
    },
  });

  const [watchedStart, watchedEnd] = useWatch({
    control,
    name: ['scheduledStartAt', 'scheduledEndAt'],
  });
  const hasAnyScheduleValue = Boolean(watchedStart || watchedEnd);

  const handleCopyUserId = async () => {
    if (!currentUser?.id) return;
    try {
      await navigator.clipboard.writeText(currentUser.id);
      setCopiedId(true);
      toast.success('Your user UUID was copied to clipboard.');
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      toast.error('Failed to copy user UUID.');
    }
  };

  const onSubmit = async (data: CreateMeetingFormData) => {
    try {
      const startRaw = data.scheduledStartAt?.trim();
      const endRaw = data.scheduledEndAt?.trim();
      await createMeetingMutation.mutateAsync({
        participantId: data.participantId.trim(),
        scheduledStartAt: startRaw ? new Date(startRaw).toISOString() : null,
        scheduledEndAt: endRaw ? new Date(endRaw).toISOString() : null,
      });
      toast.success('Meeting created successfully.');
      reset();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Failed to create meeting. Please try again.';
      toast.error(message);
    }
  };

  const submitError =
    createMeetingMutation.error instanceof ApiError
      ? createMeetingMutation.error.message
      : createMeetingMutation.error
        ? 'Failed to create meeting.'
        : null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 md:py-10 space-y-6">
      {/* Temporary Notice */}
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-warning-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="warning" size="sm">
                Temporary Meetings Workspace
              </Badge>
            </div>
            <p className="text-xs text-amber-900/90 leading-relaxed">
              This page is a temporary workspace to create, list, and test
              1-on-1 LiveKit meetings before the Scheduling &amp; Sessions
              feature lands.
            </p>
          </div>
        </div>

        {currentUser?.id && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2 shrink-0">
            <div className="text-left">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Your User UUID
              </p>
              <p className="font-mono text-xs text-foreground">
                {currentUser.id}
              </p>
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void handleCopyUserId()}
              aria-label="Copy your user UUID"
              leftIcon={
                copiedId ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
            >
              {copiedId ? 'Copied' : 'Copy'}
            </Button>
          </div>
        )}
      </div>

      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
            Live Meetings
          </h1>
          <p className="mt-1 text-sm text-muted">
            Create an ad-hoc or scheduled 1-on-1 meeting and enter the live
            audio &amp; screen-share room.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Create Meeting Form */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Create Test Meeting</CardTitle>
            <CardDescription>
              Leave schedule fields blank for an ad-hoc meeting joinable
              anytime, or set both timestamps to test join windows.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleSubmit(onSubmit)(e)}
              className="space-y-4"
              noValidate
            >
              <TextInput
                label="Other Participant UUID"
                placeholder="e.g. 123e4567-e89b-12d3-a456-426614174000"
                required
                leftIcon={<UserPlus className="h-4 w-4" />}
                error={errors.participantId?.message}
                {...register('participantId')}
              />

              <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground-secondary flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    Optional Schedule Window
                  </span>
                  {hasAnyScheduleValue && (
                    <button
                      type="button"
                      onClick={() => {
                        setValue('scheduledStartAt', '', {
                          shouldValidate: true,
                        });
                        setValue('scheduledEndAt', '', {
                          shouldValidate: true,
                        });
                      }}
                      className="text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      Clear (Ad-hoc)
                    </button>
                  )}
                </div>

                <TextInput
                  label="Scheduled Start"
                  type="datetime-local"
                  error={errors.scheduledStartAt?.message}
                  {...register('scheduledStartAt')}
                />

                <TextInput
                  label="Scheduled End"
                  type="datetime-local"
                  error={errors.scheduledEndAt?.message}
                  {...register('scheduledEndAt')}
                />
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-error-border bg-error-surface p-3 text-xs text-error-foreground"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" />
                  <span>{submitError}</span>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={createMeetingMutation.isPending}
                leftIcon={<Video className="h-4 w-4" />}
                className="w-full"
              >
                Create Meeting
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Meetings List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">
              Your Meetings ({meetings.length})
            </h2>
          </div>

          {isLoading ? (
            <Card className="flex items-center justify-center py-12">
              <div className="flex flex-col items-center gap-3">
                <div className="h-7 w-7 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                <p className="text-xs font-medium text-muted">
                  Loading meetings...
                </p>
              </div>
            </Card>
          ) : isError ? (
            <Card className="border-error-border bg-error-surface/40">
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Could not load meetings
                    </p>
                    <p className="text-xs text-muted">
                      {error?.message || 'An unexpected error occurred.'}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void refetch()}
                >
                  Retry
                </Button>
              </div>
            </Card>
          ) : meetings.length === 0 ? (
            <Card className="py-12 text-center">
              <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-primary">
                  <Video className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-foreground">
                  No meetings yet
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  Create a test meeting using another user&apos;s UUID to test
                  the pre-join lobby, live audio, and screen sharing.
                </p>
              </div>
            </Card>
          ) : (
            <div className="space-y-3">
              {meetings.map((meeting) => {
                const otherUser = getOtherMeetingParticipant(
                  meeting,
                  currentUser?.id,
                );
                const statusBadge = STATUS_BADGE_MAP[meeting.status];
                const windowHint = getWindowHint(meeting);

                return (
                  <Card key={meeting.id} className="p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-3.5">
                        <Avatar
                          name={otherUser.name}
                          src={otherUser.avatarUrl ?? undefined}
                          size="lg"
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-foreground">
                              Meeting with {otherUser.name}
                            </h3>
                            <Badge variant={statusBadge.variant} size="sm">
                              {statusBadge.label}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-1.5 text-xs text-muted">
                            <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span>
                              {formatMeetingWindow(
                                meeting.scheduledStartAt,
                                meeting.scheduledEndAt,
                              )}
                            </span>
                          </div>

                          {windowHint && (
                            <p className="text-xs font-medium text-amber-700">
                              {windowHint}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:shrink-0">
                        <Link
                          to={ROUTES.MEETING_ROOM(meeting.id)}
                          className={buttonClassName({
                            variant: 'primary',
                            size: 'sm',
                          })}
                        >
                          <Video className="h-3.5 w-3.5 shrink-0" />
                          <span>Enter Meeting</span>
                        </Link>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
