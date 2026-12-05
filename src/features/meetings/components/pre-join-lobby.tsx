import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  Lock,
  Mic,
  MicOff,
  RefreshCw,
  Video,
  Volume2,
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
import { MeetingStageShell } from '@/features/meetings/components/meeting-stage-shell';
import { useAudioInputDevices } from '@/features/meetings/hooks/use-audio-input-devices';
import { useJoinMeeting } from '@/features/meetings/hooks/use-meetings';
import type {
  Meeting,
  MeetingCurrentUser,
  MeetingJoinConfig,
} from '@/features/meetings/types/meeting.types';
import {
  formatMeetingWindow,
  getJoinWindowInfo,
  getJoinWindowMessage,
  getMicrophoneAccessErrorMessage,
  getOtherMeetingParticipant,
} from '@/features/meetings/utils/meeting-helpers';
import { useToast } from '@/hooks/use-toast';
import { ROUTES } from '@/routes/paths';
import { cn } from '@/utils/cn';

export interface PreJoinLobbyProps {
  meetingId: string;
  meeting: Meeting | undefined;
  currentUser?: MeetingCurrentUser;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  onJoined: (config: MeetingJoinConfig) => void;
}

export function PreJoinLobby({
  meetingId,
  meeting,
  currentUser,
  isLoading,
  error,
  onRetry,
  onJoined,
}: PreJoinLobbyProps) {
  const toast = useToast();
  const joinMutation = useJoinMeeting();
  const {
    devices: audioDevices,
    hasUnlabeledDevices,
    refreshDevices,
  } = useAudioInputDevices();

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [initialMuted, setInitialMuted] = useState<boolean>(false);
  const [listenOnly, setListenOnly] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [isCheckingMic, setIsCheckingMic] = useState<boolean>(true);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const previewStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const previewRequestIdRef = useRef<number>(0);
  const activeDeviceIdRef = useRef<string>('');
  const wasListenOnlyRef = useRef<boolean>(false);

  const stopPreviewHardware = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (previewStreamRef.current) {
      previewStreamRef.current.getTracks().forEach((track) => track.stop());
      previewStreamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
  }, []);

  // Re-evaluate join window every 15s while waiting in lobby
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(interval);
  }, []);

  const windowInfo = meeting ? getJoinWindowInfo(meeting, nowMs) : null;
  const canOpenAudioPreview = Boolean(meeting && windowInfo?.state === 'open');

  const startMicPreview = useCallback(
    async (requestedDeviceId?: string) => {
      const requestId = ++previewRequestIdRef.current;
      stopPreviewHardware();
      setIsCheckingMic(true);
      setMicError(null);
      setListenOnly(false);

      if (!navigator.mediaDevices?.getUserMedia) {
        await refreshDevices();
        if (previewRequestIdRef.current !== requestId) return;
        setListenOnly(true);
        setInitialMuted(true);
        setMicError(
          'Your browser does not support microphone capture. You can still join in listen-only mode.',
        );
        setIsCheckingMic(false);
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: requestedDeviceId
              ? { deviceId: { exact: requestedDeviceId } }
              : true,
          });
        } catch (specificErr) {
          if (!requestedDeviceId) {
            throw specificErr;
          }
          // Fallback to default device if a previously selected device is unavailable
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }

        if (previewRequestIdRef.current !== requestId) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        previewStreamRef.current = stream;

        const inputs = await refreshDevices();
        if (previewRequestIdRef.current !== requestId) return;

        const trackDeviceId = stream
          .getAudioTracks()[0]
          ?.getSettings()?.deviceId;
        const resolvedDeviceId =
          (trackDeviceId && inputs.some((d) => d.deviceId === trackDeviceId)
            ? trackDeviceId
            : undefined) ??
          (requestedDeviceId &&
          inputs.some((d) => d.deviceId === requestedDeviceId)
            ? requestedDeviceId
            : undefined) ??
          inputs[0]?.deviceId ??
          '';

        activeDeviceIdRef.current = resolvedDeviceId;
        setSelectedDeviceId(resolvedDeviceId);

        const AudioContextCtor = window.AudioContext;
        if (AudioContextCtor) {
          const audioContext = new AudioContextCtor();
          audioContextRef.current = audioContext;

          if (audioContext.state === 'suspended') {
            await audioContext.resume().catch(() => undefined);
          }

          if (previewRequestIdRef.current !== requestId) return;

          const source = audioContext.createMediaStreamSource(stream);
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.7;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateLevel = () => {
            if (previewRequestIdRef.current !== requestId) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i += 1) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            const normalized = Math.min(100, Math.round((avg / 128) * 100));
            setMicLevel(normalized);
            animationFrameRef.current = requestAnimationFrame(updateLevel);
          };

          animationFrameRef.current = requestAnimationFrame(updateLevel);
        }

        if (wasListenOnlyRef.current) {
          wasListenOnlyRef.current = false;
          setInitialMuted(false);
        }
        setIsCheckingMic(false);
      } catch (err) {
        // Always enumerate available inputs even when getUserMedia fails (e.g. busy default mic)
        const inputs = await refreshDevices();
        if (previewRequestIdRef.current !== requestId) return;

        if (!activeDeviceIdRef.current && inputs[0]?.deviceId) {
          activeDeviceIdRef.current = inputs[0].deviceId;
          setSelectedDeviceId(inputs[0].deviceId);
        }

        wasListenOnlyRef.current = true;
        setListenOnly(true);
        setInitialMuted(true);
        setMicLevel(0);
        setMicError(getMicrophoneAccessErrorMessage(err, 'lobby'));
        setIsCheckingMic(false);
      }
    },
    [refreshDevices, stopPreviewHardware],
  );

  // Request microphone permission once when lobby opens
  useEffect(() => {
    if (!canOpenAudioPreview) {
      previewRequestIdRef.current += 1;
      stopPreviewHardware();
      return;
    }

    void startMicPreview(activeDeviceIdRef.current || undefined);

    return () => {
      previewRequestIdRef.current += 1;
      stopPreviewHardware();
    };
  }, [canOpenAudioPreview, startMicPreview, stopPreviewHardware]);

  // Recover automatically if active device was unplugged
  useEffect(() => {
    if (!canOpenAudioPreview || audioDevices.length === 0) return;
    const currentId = activeDeviceIdRef.current;
    if (currentId && !audioDevices.some((d) => d.deviceId === currentId)) {
      const fallbackId = audioDevices[0].deviceId;
      activeDeviceIdRef.current = fallbackId;
      setSelectedDeviceId(fallbackId);
      void startMicPreview(fallbackId);
    }
  }, [audioDevices, canOpenAudioPreview, startMicPreview]);

  const handleSelectDevice = (nextDeviceId: string) => {
    setSelectedDeviceId(nextDeviceId);
    activeDeviceIdRef.current = nextDeviceId;
    if (canOpenAudioPreview) {
      void startMicPreview(nextDeviceId);
    }
  };

  const handleRetryMic = () => {
    void startMicPreview(activeDeviceIdRef.current || undefined);
  };

  const handleJoinMeeting = async () => {
    try {
      const response = await joinMutation.mutateAsync(meetingId);
      stopPreviewHardware();
      setMicLevel(0);
      onJoined({
        token: response.token,
        livekitUrl: response.livekitUrl,
        roomName: response.roomName,
        meeting: response.meeting,
        initialMuted: listenOnly ? true : initialMuted,
        selectedAudioDeviceId: selectedDeviceId,
        listenOnly,
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Unable to join this meeting right now.';
      toast.error(message);
    }
  };

  if (isLoading) {
    return (
      <MeetingStageShell showBackLink>
        <Card className="w-full max-w-md py-12 text-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-sm font-medium text-muted">
              Preparing your meeting lobby...
            </p>
          </div>
        </Card>
      </MeetingStageShell>
    );
  }

  if (error || !meeting) {
    const statusCode = error instanceof ApiError ? error.statusCode : null;
    const isForbidden = statusCode === 403;
    const isNotFound = statusCode === 404;

    return (
      <MeetingStageShell showBackLink>
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-error-surface text-error">
              {isForbidden ? (
                <Lock className="h-6 w-6" />
              ) : (
                <AlertCircle className="h-6 w-6" />
              )}
            </div>
            <CardTitle>
              {isForbidden
                ? 'Access Denied'
                : isNotFound
                  ? 'Meeting Not Found'
                  : 'Unable to Load Meeting'}
            </CardTitle>
            <CardDescription>
              {isForbidden
                ? 'Only the two assigned participants can access this private mentorship meeting.'
                : isNotFound
                  ? 'This meeting does not exist or may have been removed.'
                  : error?.message ||
                    'Something went wrong while fetching meeting details.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center gap-3 pt-2">
            {!isForbidden && !isNotFound && (
              <Button
                variant="outline"
                size="md"
                onClick={onRetry}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Try Again
              </Button>
            )}
            <Link
              to={ROUTES.MEETINGS}
              className={buttonClassName({ variant: 'primary', size: 'md' })}
            >
              Back to Meetings
            </Link>
          </CardContent>
        </Card>
      </MeetingStageShell>
    );
  }

  const otherParticipant = getOtherMeetingParticipant(meeting, currentUser?.id);
  const blockedWindowMessage = windowInfo
    ? getJoinWindowMessage(windowInfo)
    : null;

  if (blockedWindowMessage) {
    return (
      <MeetingStageShell showBackLink>
        <Card className="w-full max-w-lg text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-surface text-amber-700">
              <Clock className="h-6 w-6" />
            </div>
            <CardTitle>{blockedWindowMessage.title}</CardTitle>
            <CardDescription>
              {blockedWindowMessage.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-center gap-3 rounded-xl border border-border bg-background p-3.5 text-left">
              <Avatar
                name={otherParticipant.name}
                src={otherParticipant.avatarUrl ?? undefined}
                size="md"
              />
              <div>
                <p className="text-sm font-bold text-foreground">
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

            <div className="flex justify-center pt-1">
              <Link
                to={ROUTES.MEETINGS}
                className={buttonClassName({
                  variant: 'primary',
                  size: 'md',
                })}
              >
                Back to Meetings
              </Link>
            </div>
          </CardContent>
        </Card>
      </MeetingStageShell>
    );
  }

  const joinErrorMessage =
    joinMutation.error instanceof ApiError ? joinMutation.error.message : null;
  const selfName = currentUser?.name || 'You';
  const selfAvatar = currentUser?.avatarUrl ?? undefined;
  const isMicActivePreview = !listenOnly && !initialMuted;
  const isVoiceDetected = !listenOnly && micLevel > 8;

  return (
    <MeetingStageShell showBackLink>
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Google Meet-style Audio Preview Stage */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-3xl border border-border bg-surface shadow-sm min-h-[340px] sm:min-h-[380px] p-8">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(15,118,110,0.08)_0%,transparent_68%)]"
              aria-hidden="true"
            />

            {/* Top-left self label */}
            <div className="absolute top-4 left-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/90 px-3 py-1 text-xs font-semibold text-foreground shadow-2xs backdrop-blur-sm">
                {selfName} (You)
              </span>
            </div>

            {/* Top-right mic status pill */}
            <div className="absolute top-4 right-4">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                  listenOnly
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : initialMuted
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-teal-200 bg-teal-50 text-teal-800',
                )}
              >
                {listenOnly ? (
                  <>
                    <MicOff className="h-3 w-3" />
                    <span>Listen-only</span>
                  </>
                ) : initialMuted ? (
                  <>
                    <MicOff className="h-3 w-3" />
                    <span>Muted</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3 w-3" />
                    <span>Mic ready</span>
                  </>
                )}
              </span>
            </div>

            {/* Center Avatar + Reactive Mic Ring */}
            <div className="relative flex items-center justify-center">
              <div
                className={cn(
                  'absolute rounded-full transition-all duration-100',
                  isVoiceDetected
                    ? isMicActivePreview
                      ? 'bg-teal-500/20'
                      : 'bg-amber-400/20'
                    : 'bg-transparent',
                )}
                style={{
                  width: `${96 + Math.round(micLevel * 0.55)}px`,
                  height: `${96 + Math.round(micLevel * 0.55)}px`,
                }}
                aria-hidden="true"
              />
              <Avatar
                name={selfName}
                src={selfAvatar}
                size="2xl"
                className="relative shadow-md ring-4 ring-surface"
              />
            </div>

            <p className="mt-5 text-xs font-medium text-muted">
              {isCheckingMic
                ? 'Checking your microphone...'
                : listenOnly
                  ? 'Joining in listen-only mode'
                  : initialMuted
                    ? 'Microphone is muted (speak to test input)'
                    : 'Microphone is live — speak to test your level'}
            </p>

            {/* Bottom Floating Mic Toggle */}
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-3">
              <button
                type="button"
                disabled={listenOnly}
                onClick={() => setInitialMuted((prev) => !prev)}
                aria-label={
                  initialMuted || listenOnly
                    ? 'Unmute microphone before joining'
                    : 'Mute microphone before joining'
                }
                className={cn(
                  'flex h-12 w-12 items-center justify-center rounded-full border shadow-md transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 active:scale-[0.985] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                  initialMuted || listenOnly
                    ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
                    : 'border-border bg-surface text-foreground hover:bg-slate-50',
                )}
              >
                {initialMuted || listenOnly ? (
                  <MicOff className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5 text-primary" />
                )}
              </button>
            </div>
          </div>

          {/* Compact Mic Device & Level Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-2xs sm:flex-row sm:items-center">
            <div className="flex-1 flex items-center gap-2.5 min-w-0">
              <Mic className="h-4 w-4 shrink-0 text-primary" />
              <select
                id="prejoin-mic-select"
                aria-label="Microphone input device"
                value={selectedDeviceId}
                disabled={audioDevices.length === 0}
                onChange={(e) => handleSelectDevice(e.target.value)}
                className={cn(
                  'w-full truncate rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors',
                  'focus:outline-none focus:border-primary focus:ring-2 focus:ring-teal-600/15',
                  'disabled:cursor-not-allowed disabled:opacity-60',
                )}
              >
                {audioDevices.length === 0 ? (
                  <option value="">
                    {isCheckingMic
                      ? 'Checking microphones...'
                      : hasUnlabeledDevices
                        ? 'Allow microphone access to list devices'
                        : 'No microphone detected'}
                  </option>
                ) : (
                  audioDevices.map((device) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex items-center gap-2 sm:w-40 shrink-0">
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-muted" />
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"
                role="progressbar"
                aria-valuenow={listenOnly ? 0 : micLevel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Microphone input level"
              >
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-75',
                    listenOnly
                      ? 'bg-slate-300'
                      : initialMuted
                        ? 'bg-amber-400'
                        : 'bg-primary',
                  )}
                  style={{ width: `${listenOnly ? 0 : micLevel}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Google Meet-style Ready-to-Join Panel */}
        <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
              <Badge variant="primary" size="sm">
                1-on-1 Live Meeting
              </Badge>
              {meeting.status === 'ACTIVE' && (
                <Badge variant="success" size="sm">
                  In Progress
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Ready to join?
            </h1>
            <p className="text-sm text-muted">
              Audio &amp; screen share session with{' '}
              <span className="font-semibold text-foreground">
                {otherParticipant.name}
              </span>
            </p>
          </div>

          <div className="w-full flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-2xs text-left">
            <Avatar
              name={otherParticipant.name}
              src={otherParticipant.avatarUrl ?? undefined}
              size="md"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">
                {otherParticipant.name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate">
                  {formatMeetingWindow(
                    meeting.scheduledStartAt,
                    meeting.scheduledEndAt,
                  )}
                </span>
              </p>
            </div>
          </div>

          {listenOnly && micError && (
            <div
              role="alert"
              className="w-full rounded-2xl border border-warning-border bg-warning-surface p-3.5 text-left text-xs text-amber-900 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Listen-only mode — Microphone unavailable
                  </p>
                  <p className="leading-relaxed text-amber-800">{micError}</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={handleRetryMic}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                className="border-amber-300 bg-surface text-amber-900 hover:bg-amber-50"
              >
                Retry microphone
              </Button>
            </div>
          )}

          {joinErrorMessage && (
            <div
              role="alert"
              className="w-full flex items-start gap-2.5 rounded-2xl border border-error-border bg-error-surface p-3.5 text-left text-xs text-error-foreground"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" />
              <span>{joinErrorMessage}</span>
            </div>
          )}

          <div className="w-full flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
            <Button
              variant="primary"
              size="lg"
              loading={joinMutation.isPending}
              onClick={() => void handleJoinMeeting()}
              leftIcon={<Video className="h-4 w-4" />}
              className="rounded-full px-7"
            >
              Join Meeting
            </Button>
            <Link
              to={ROUTES.MEETINGS}
              className={buttonClassName({
                variant: 'outline',
                size: 'lg',
                className: 'rounded-full',
              })}
            >
              Cancel
            </Link>
          </div>
        </div>
      </div>
    </MeetingStageShell>
  );
}
