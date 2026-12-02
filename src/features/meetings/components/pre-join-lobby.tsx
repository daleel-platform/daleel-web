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

  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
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

  const enumerateAudioInputs = useCallback(async (): Promise<
    MediaDeviceInfo[]
  > => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter(
      (d) => d.kind === 'audioinput' && d.deviceId.length > 0,
    );
    setAudioDevices(inputs);
    return inputs;
  }, []);

  const startMicPreview = useCallback(
    async (requestedDeviceId?: string) => {
      const requestId = ++previewRequestIdRef.current;
      stopPreviewHardware();
      setIsCheckingMic(true);
      setMicError(null);
      setListenOnly(false);

      if (!navigator.mediaDevices?.getUserMedia) {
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
        } catch {
          // Fallback to default device if a previously selected device is unavailable
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }

        if (previewRequestIdRef.current !== requestId) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        previewStreamRef.current = stream;

        const inputs = await enumerateAudioInputs();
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

        setIsCheckingMic(false);
      } catch (err) {
        if (previewRequestIdRef.current !== requestId) return;
        setListenOnly(true);
        setInitialMuted(true);
        setMicError(getMicrophoneAccessErrorMessage(err, 'lobby'));
        setIsCheckingMic(false);
      }
    },
    [enumerateAudioInputs, stopPreviewHardware],
  );

  // Request microphone permission once when lobby opens, and track plugged/unplugged devices
  useEffect(() => {
    if (!canOpenAudioPreview) {
      previewRequestIdRef.current += 1;
      stopPreviewHardware();
      return;
    }

    void startMicPreview(activeDeviceIdRef.current || undefined);

    const handleDeviceChange = () => {
      void enumerateAudioInputs().then((inputs) => {
        const currentId = activeDeviceIdRef.current;
        if (
          currentId &&
          inputs.length > 0 &&
          !inputs.some((d) => d.deviceId === currentId)
        ) {
          const fallbackId = inputs[0].deviceId;
          activeDeviceIdRef.current = fallbackId;
          setSelectedDeviceId(fallbackId);
          void startMicPreview(fallbackId);
        }
      });
    };

    navigator.mediaDevices?.addEventListener(
      'devicechange',
      handleDeviceChange,
    );

    return () => {
      previewRequestIdRef.current += 1;
      navigator.mediaDevices?.removeEventListener(
        'devicechange',
        handleDeviceChange,
      );
      stopPreviewHardware();
    };
  }, [
    canOpenAudioPreview,
    enumerateAudioInputs,
    startMicPreview,
    stopPreviewHardware,
  ]);

  const handleSelectDevice = (nextDeviceId: string) => {
    setSelectedDeviceId(nextDeviceId);
    activeDeviceIdRef.current = nextDeviceId;
    if (canOpenAudioPreview) {
      void startMicPreview(nextDeviceId);
    }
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

  return (
    <MeetingStageShell showBackLink>
      <div className="w-full max-w-2xl space-y-5">
        {/* Meeting Summary Card */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <Avatar
                  name={otherParticipant.name}
                  src={otherParticipant.avatarUrl ?? undefined}
                  size="lg"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="primary" size="sm">
                      1-on-1 Live Meeting
                    </Badge>
                    {meeting.status === 'ACTIVE' && (
                      <Badge variant="success" size="sm">
                        In Progress
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="mt-1">
                    Meeting with {otherParticipant.name}
                  </CardTitle>
                  <p className="text-xs text-muted mt-0.5 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    <span>
                      {formatMeetingWindow(
                        meeting.scheduledStartAt,
                        meeting.scheduledEndAt,
                      )}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5 pt-2">
            {listenOnly && micError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-warning-border bg-warning-surface p-4 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Microphone unavailable — Listen-only mode enabled
                  </p>
                  <p className="leading-relaxed text-amber-800">{micError}</p>
                </div>
              </div>
            )}

            {/* Microphone Device Selector */}
            <div className="space-y-2">
              <label
                htmlFor="prejoin-mic-select"
                className="text-xs font-semibold text-foreground-secondary flex items-center gap-1.5"
              >
                <Mic className="h-3.5 w-3.5 text-primary" />
                <span>Microphone Input</span>
              </label>

              <select
                id="prejoin-mic-select"
                value={selectedDeviceId}
                disabled={listenOnly || audioDevices.length === 0}
                onChange={(e) => handleSelectDevice(e.target.value)}
                className={cn(
                  'w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground shadow-2xs transition-colors',
                  'focus:outline-none focus:border-primary focus:ring-4 focus:ring-teal-600/10',
                  'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-muted',
                )}
              >
                {audioDevices.length === 0 ? (
                  <option value="">
                    {isCheckingMic
                      ? 'Checking microphone devices...'
                      : 'No microphone available'}
                  </option>
                ) : (
                  audioDevices.map((device, index) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label || `Microphone ${index + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Live Mic Level Preview */}
            <div className="rounded-xl border border-border bg-background/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground-secondary flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5 text-primary" />
                  <span>Microphone Input Level</span>
                </span>
                <span className="text-muted font-medium">
                  {listenOnly
                    ? 'Listen-only'
                    : initialMuted
                      ? 'Will join muted (testing mic)'
                      : 'Ready to speak'}
                </span>
              </div>

              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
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

            {joinErrorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-error-border bg-error-surface p-3.5 text-xs text-error-foreground"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" />
                <span>{joinErrorMessage}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                variant={initialMuted || listenOnly ? 'outline' : 'secondary'}
                size="md"
                disabled={listenOnly}
                onClick={() => setInitialMuted((prev) => !prev)}
                leftIcon={
                  initialMuted || listenOnly ? (
                    <MicOff className="h-4 w-4 text-error" />
                  ) : (
                    <Mic className="h-4 w-4 text-primary" />
                  )
                }
              >
                {listenOnly
                  ? 'Listen-Only Mode'
                  : initialMuted
                    ? 'Mic Muted on Entry'
                    : 'Mic Live on Entry'}
              </Button>

              <Button
                variant="primary"
                size="lg"
                loading={joinMutation.isPending}
                onClick={() => void handleJoinMeeting()}
                leftIcon={<Video className="h-4 w-4" />}
              >
                Join Meeting
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </MeetingStageShell>
  );
}
