import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useConnectionState,
  useIsSpeaking,
  useLocalParticipant,
  useMediaDeviceSelect,
  useParticipants,
  useRoomContext,
  useTrackMutedIndicator,
  useTracks,
} from '@livekit/components-react';
import {
  ConnectionState,
  DisconnectReason,
  type MediaDeviceFailure,
  type Participant,
  type Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronUp,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  UserCheck,
  Volume2,
} from 'lucide-react';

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
import { DaleelLogo } from '@/components/logo';
import { MeetingStageShell } from '@/features/meetings/components/meeting-stage-shell';
import type {
  Meeting,
  MeetingJoinConfig,
  MeetingParticipant,
} from '@/features/meetings/types/meeting.types';
import {
  getMicrophoneAccessErrorMessage,
  getOtherMeetingParticipant,
} from '@/features/meetings/utils/meeting-helpers';
import { useToast } from '@/hooks/use-toast';
import { ROUTES } from '@/routes/paths';
import { cn } from '@/utils/cn';

export interface InCallRoomProps {
  joinConfig: MeetingJoinConfig;
  currentUserId: string | undefined;
  onLeave: () => void;
  onReturnToLobby: () => void;
}

interface ParticipantCardProps {
  participant: Participant;
  meeting: Meeting;
  isLocal: boolean;
  compact?: boolean;
}

function resolveParticipantProfile(
  participant: Participant,
  meeting: Meeting,
): MeetingParticipant {
  if (participant.identity === meeting.participant1Id) {
    return meeting.participant1;
  }
  if (participant.identity === meeting.participant2Id) {
    return meeting.participant2;
  }
  return {
    id: participant.identity,
    name: participant.name || 'Participant',
    avatarUrl: null,
  };
}

function getDisconnectDescription(
  reason: DisconnectReason | undefined,
  connectionError: string | null,
): string {
  if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
    return 'You opened this meeting in another browser tab or window, so this tab was disconnected cleanly.';
  }
  if (reason === DisconnectReason.ROOM_DELETED) {
    return 'The meeting room was closed.';
  }
  if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
    return 'You were disconnected from the meeting room.';
  }
  if (connectionError) {
    return connectionError;
  }
  return 'Your connection to the meeting room was lost.';
}

function ParticipantCard({
  participant,
  meeting,
  isLocal,
  compact = false,
}: ParticipantCardProps) {
  const isSpeaking = useIsSpeaking(participant);
  const { isMuted: isTrackMuted } = useTrackMutedIndicator({
    participant,
    source: Track.Source.Microphone,
  });

  const isMicMuted = !participant.isMicrophoneEnabled || isTrackMuted;
  const profile = resolveParticipantProfile(participant, meeting);

  return (
    <Card
      className={cn(
        'relative flex flex-col items-center justify-center text-center transition-all duration-150',
        compact ? 'p-4' : 'p-8 min-h-[260px]',
        isSpeaking && !isMicMuted
          ? 'border-teal-500 ring-2 ring-teal-500/25 shadow-md'
          : 'border-border',
      )}
    >
      <div className="absolute top-3.5 right-3.5">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
            isMicMuted
              ? 'border-red-200 bg-red-50 text-red-700'
              : isSpeaking
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-slate-50 text-slate-700',
          )}
        >
          {isMicMuted ? (
            <>
              <MicOff className="h-3 w-3" />
              <span>Muted</span>
            </>
          ) : (
            <>
              <Mic className="h-3 w-3" />
              <span>{isSpeaking ? 'Speaking' : 'Live'}</span>
            </>
          )}
        </span>
      </div>

      <Avatar
        name={profile.name}
        src={profile.avatarUrl ?? undefined}
        size={compact ? 'lg' : 'xl'}
        status="online"
        className={cn(
          'transition-transform duration-150',
          isSpeaking && !isMicMuted && 'scale-105',
        )}
      />

      <div className="mt-3.5 space-y-1">
        <div className="flex items-center justify-center gap-1.5">
          <p
            className={cn(
              'font-bold text-foreground',
              compact ? 'text-sm' : 'text-base',
            )}
          >
            {profile.name}
          </p>
          {isLocal && (
            <Badge variant="primary" size="sm">
              You
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted">
          {isLocal ? 'Connected in room' : 'Connected participant'}
        </p>
      </div>
    </Card>
  );
}

interface WaitingParticipantCardProps {
  otherParticipant: MeetingParticipant;
  compact?: boolean;
}

function WaitingParticipantCard({
  otherParticipant,
  compact = false,
}: WaitingParticipantCardProps) {
  return (
    <Card
      className={cn(
        'relative flex flex-col items-center justify-center text-center border-dashed border-border-strong bg-background/60',
        compact ? 'p-4' : 'p-8 min-h-[260px]',
      )}
    >
      <div className="absolute top-3.5 right-3.5">
        <Badge variant="default" size="sm">
          Waiting
        </Badge>
      </div>
      <Avatar
        name={otherParticipant.name}
        src={otherParticipant.avatarUrl ?? undefined}
        size={compact ? 'lg' : 'xl'}
        className="opacity-70"
      />
      <div className="mt-3.5 space-y-1">
        <p
          className={cn(
            'font-bold text-foreground-secondary',
            compact ? 'text-sm' : 'text-base',
          )}
        >
          {otherParticipant.name}
        </p>
        <p className="text-xs text-muted">Waiting for participant to join...</p>
      </div>
    </Card>
  );
}

interface DisconnectState {
  hasUnexpectedDisconnect: boolean;
  reason: DisconnectReason | undefined;
  connectionError: string | null;
}

function getRemoteScreenShareParticipant(room: Room): Participant | undefined {
  for (const participant of room.remoteParticipants.values()) {
    if (
      participant.isScreenShareEnabled ||
      participant.getTrackPublication(Track.Source.ScreenShare) != null
    ) {
      return participant;
    }
  }
  return undefined;
}

interface ParticipantPairProps {
  localParticipant: Participant;
  remoteParticipant: Participant | undefined;
  otherExpectedParticipant: MeetingParticipant;
  meeting: Meeting;
  compact?: boolean;
}

function ParticipantPair({
  localParticipant,
  remoteParticipant,
  otherExpectedParticipant,
  meeting,
  compact = false,
}: ParticipantPairProps) {
  return (
    <>
      <ParticipantCard
        participant={localParticipant}
        meeting={meeting}
        isLocal
        compact={compact}
      />
      {remoteParticipant ? (
        <ParticipantCard
          participant={remoteParticipant}
          meeting={meeting}
          isLocal={false}
          compact={compact}
        />
      ) : (
        <WaitingParticipantCard
          otherParticipant={otherExpectedParticipant}
          compact={compact}
        />
      )}
    </>
  );
}

interface MeetingRoomStageProps {
  joinConfig: MeetingJoinConfig;
  currentUserId: string | undefined;
  disconnectState: DisconnectState;
  onIntentionalLeave: () => void;
  onForceLeave: () => void;
  onReturnToLobby: () => void;
}

function MeetingRoomStage({
  joinConfig,
  currentUserId,
  disconnectState,
  onIntentionalLeave,
  onForceLeave,
  onReturnToLobby,
}: MeetingRoomStageProps) {
  const toast = useToast();
  const room = useRoomContext();
  const connectionState = useConnectionState(room);
  const participants = useParticipants({ room });
  const { isMicrophoneEnabled, isScreenShareEnabled, localParticipant } =
    useLocalParticipant({ room });
  const screenShareTracks = useTracks([Track.Source.ScreenShare], { room });

  const {
    devices: audioDevices,
    activeDeviceId,
    setActiveMediaDevice,
  } = useMediaDeviceSelect({
    kind: 'audioinput',
    room,
    requestPermissions: false,
    onError: (err) => {
      toast.error(err.message || 'Unable to switch microphone device.');
    },
  });

  const [canPlaybackAudio, setCanPlaybackAudio] = useState<boolean>(
    () => room.canPlaybackAudio,
  );
  const [isMicMenuOpen, setIsMicMenuOpen] = useState<boolean>(false);
  const [isTogglingMic, setIsTogglingMic] = useState<boolean>(false);
  const [isTogglingScreen, setIsTogglingScreen] = useState<boolean>(false);
  const [isLeaving, setIsLeaving] = useState<boolean>(false);

  const micMenuRef = useRef<HTMLDivElement | null>(null);
  const leaveFallbackTimerRef = useRef<number | null>(null);
  const isStartingScreenShareRef = useRef<boolean>(false);
  const remoteScreenShareDuringStartRef = useRef<boolean>(false);
  const localScreenShareStartedAtRef = useRef<number | null>(null);

  // Listen to AudioPlaybackStatusChanged for Safari / strict autoplay fallback
  useEffect(() => {
    const syncPlayback = () => {
      setCanPlaybackAudio(room.canPlaybackAudio);
    };

    const handlePlaybackChanged = (playing: boolean) => {
      setCanPlaybackAudio(playing);
    };

    syncPlayback();
    room.on(RoomEvent.AudioPlaybackStatusChanged, handlePlaybackChanged);
    room.on(RoomEvent.Connected, syncPlayback);

    return () => {
      room.off(RoomEvent.AudioPlaybackStatusChanged, handlePlaybackChanged);
      room.off(RoomEvent.Connected, syncPlayback);
    };
  }, [room]);

  // Apply pre-selected mic device once connected if user is not muted/listen-only
  useEffect(() => {
    if (
      connectionState === ConnectionState.Connected &&
      joinConfig.selectedAudioDeviceId &&
      !joinConfig.listenOnly
    ) {
      void room
        .switchActiveDevice('audioinput', joinConfig.selectedAudioDeviceId)
        .catch(() => undefined);
    }
  }, [
    connectionState,
    joinConfig.listenOnly,
    joinConfig.selectedAudioDeviceId,
    room,
  ]);

  // Ensure local screen share cleans up cleanly when browser native "Stop sharing" is clicked
  useEffect(() => {
    const localPub = localParticipant.getTrackPublication(
      Track.Source.ScreenShare,
    );
    const mediaTrack = localPub?.track?.mediaStreamTrack;
    if (!mediaTrack) return;

    const handleEnded = () => {
      void localParticipant.setScreenShareEnabled(false).catch(() => undefined);
    };

    mediaTrack.addEventListener('ended', handleEnded);
    return () => {
      mediaTrack.removeEventListener('ended', handleEnded);
    };
  }, [isScreenShareEnabled, localParticipant]);

  // Close mic device menu when clicking outside
  useEffect(() => {
    if (!isMicMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        micMenuRef.current &&
        !micMenuRef.current.contains(event.target as Node)
      ) {
        setIsMicMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMicMenuOpen]);

  // Clean up leave fallback timer on unmount
  useEffect(() => {
    return () => {
      if (leaveFallbackTimerRef.current !== null) {
        window.clearTimeout(leaveFallbackTimerRef.current);
      }
    };
  }, []);

  const remoteParticipants = useMemo(
    () => participants.filter((p) => !p.isLocal),
    [participants],
  );
  const remoteParticipant = remoteParticipants[0];
  const otherExpectedParticipant = getOtherMeetingParticipant(
    joinConfig.meeting,
    currentUserId,
  );

  const activeScreenShareTrack = screenShareTracks[0];
  const remoteScreenShareParticipant = useMemo(
    () =>
      screenShareTracks.find((trackRef) => !trackRef.participant.isLocal)
        ?.participant ?? remoteParticipants.find((p) => p.isScreenShareEnabled),
    [remoteParticipants, screenShareTracks],
  );
  const remoteScreenShareActive = Boolean(remoteScreenShareParticipant);

  // Guard against simultaneous screen-share race condition
  useEffect(() => {
    if (isStartingScreenShareRef.current && remoteScreenShareActive) {
      remoteScreenShareDuringStartRef.current = true;
    }

    if (
      isScreenShareEnabled &&
      remoteScreenShareActive &&
      remoteScreenShareParticipant
    ) {
      const startedRecently =
        localScreenShareStartedAtRef.current !== null &&
        Date.now() - localScreenShareStartedAtRef.current < 2500;
      const losesTieBreaker =
        localParticipant.identity.localeCompare(
          remoteScreenShareParticipant.identity,
        ) > 0;

      if (
        isStartingScreenShareRef.current ||
        (startedRecently && losesTieBreaker)
      ) {
        localScreenShareStartedAtRef.current = null;
        void localParticipant
          .setScreenShareEnabled(false)
          .catch(() => undefined);
        toast.warning('Only one screen share is allowed at a time.');
      }
    }
  }, [
    isScreenShareEnabled,
    localParticipant,
    remoteScreenShareActive,
    remoteScreenShareParticipant,
    toast,
  ]);

  const handleEnableAudio = async () => {
    try {
      await room.startAudio();
      setCanPlaybackAudio(room.canPlaybackAudio);
    } catch {
      toast.error('Unable to start audio playback. Please try clicking again.');
    }
  };

  const handleToggleMic = async () => {
    if (isTogglingMic) return;
    const nextEnabled = !isMicrophoneEnabled;

    if (nextEnabled && !navigator.mediaDevices?.getUserMedia) {
      toast.warning(
        'Microphone capture is not supported in this browser. You are in listen-only mode.',
      );
      return;
    }

    setIsTogglingMic(true);
    try {
      await localParticipant.setMicrophoneEnabled(
        nextEnabled,
        nextEnabled && (activeDeviceId || joinConfig.selectedAudioDeviceId)
          ? {
              deviceId: activeDeviceId || joinConfig.selectedAudioDeviceId,
            }
          : undefined,
      );
    } catch (err) {
      const isPermissionError =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' ||
          err.name === 'PermissionDeniedError');

      if (!isPermissionError && audioDevices.length === 0) {
        toast.warning(
          'No microphone was detected on this device. Connect a microphone to unmute.',
        );
      } else {
        toast.warning(getMicrophoneAccessErrorMessage(err, 'in-call'));
      }
    } finally {
      setIsTogglingMic(false);
    }
  };

  const handleSelectMicDevice = async (deviceId: string) => {
    setIsMicMenuOpen(false);
    try {
      await setActiveMediaDevice(deviceId);
      await room.switchActiveDevice('audioinput', deviceId);
      toast.success('Microphone switched.');
    } catch {
      toast.error('Could not switch to the selected microphone.');
    }
  };

  const handleToggleScreenShare = async () => {
    if (isTogglingScreen) return;

    if (
      !isScreenShareEnabled &&
      (remoteScreenShareActive ||
        Boolean(getRemoteScreenShareParticipant(room)))
    ) {
      toast.warning('Only one screen share is allowed at a time.');
      return;
    }

    setIsTogglingScreen(true);
    try {
      if (isScreenShareEnabled) {
        localScreenShareStartedAtRef.current = null;
        await localParticipant.setScreenShareEnabled(false);
      } else {
        isStartingScreenShareRef.current = true;
        remoteScreenShareDuringStartRef.current = false;
        await localParticipant.setScreenShareEnabled(true, { audio: true });

        if (
          remoteScreenShareDuringStartRef.current ||
          Boolean(getRemoteScreenShareParticipant(room))
        ) {
          await localParticipant
            .setScreenShareEnabled(false)
            .catch(() => undefined);
          toast.warning('Only one screen share is allowed at a time.');
        } else {
          localScreenShareStartedAtRef.current = Date.now();
        }
      }
    } catch (err) {
      const isCancelled =
        err instanceof Error &&
        (err.name === 'NotAllowedError' || err.name === 'AbortError');
      if (!isCancelled) {
        toast.error('Failed to start screen sharing.');
      }
    } finally {
      isStartingScreenShareRef.current = false;
      remoteScreenShareDuringStartRef.current = false;
      setIsTogglingScreen(false);
    }
  };

  const handleLeave = async () => {
    if (isLeaving) return;
    setIsLeaving(true);
    onIntentionalLeave();

    if (
      room.state === ConnectionState.Disconnected ||
      Boolean(disconnectState.connectionError)
    ) {
      void room.disconnect(true).catch(() => undefined);
      onForceLeave();
      return;
    }

    leaveFallbackTimerRef.current = window.setTimeout(() => {
      onForceLeave();
    }, 1000);

    try {
      await room.disconnect(true);
    } catch {
      onForceLeave();
    }
  };

  const selectedMicId = activeDeviceId || joinConfig.selectedAudioDeviceId;

  if (disconnectState.hasUnexpectedDisconnect) {
    return (
      <MeetingStageShell>
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-error-surface text-error">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle>Disconnected from Meeting</CardTitle>
            <CardDescription>
              {getDisconnectDescription(
                disconnectState.reason,
                disconnectState.connectionError,
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button variant="primary" size="md" onClick={onReturnToLobby}>
              Return to Pre-Join Lobby
            </Button>
            <Link
              to={ROUTES.MEETINGS}
              className={buttonClassName({ variant: 'outline', size: 'md' })}
            >
              Back to Meetings
            </Link>
          </CardContent>
        </Card>
      </MeetingStageShell>
    );
  }

  const sharerProfile = activeScreenShareTrack
    ? resolveParticipantProfile(
        activeScreenShareTrack.participant,
        joinConfig.meeting,
      )
    : null;

  const isDisconnectedStatus =
    connectionState === ConnectionState.Disconnected ||
    disconnectState.hasUnexpectedDisconnect ||
    Boolean(disconnectState.connectionError);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <RoomAudioRenderer />

      {/* Top In-Call Bar */}
      <header className="border-b border-border bg-surface px-6 py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <DaleelLogo size="sm" />
            <div className="h-4 w-px bg-border hidden sm:block" />
            <div className="hidden sm:block">
              <p className="text-sm font-bold text-foreground leading-tight">
                1-on-1 Meeting with {otherExpectedParticipant.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isDisconnectedStatus ? (
              <Badge
                variant="default"
                size="sm"
                className="border-error-border bg-error-surface text-error-foreground"
              >
                <AlertCircle className="h-3 w-3 text-error" />
                <span>Disconnected</span>
              </Badge>
            ) : connectionState === ConnectionState.Connecting ? (
              <Badge variant="default" size="sm">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Connecting...</span>
              </Badge>
            ) : connectionState === ConnectionState.Connected ? (
              <Badge variant="success" size="sm">
                <UserCheck className="h-3 w-3" />
                <span>Connected</span>
              </Badge>
            ) : (
              <Badge variant="warning" size="sm">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Reconnecting...</span>
              </Badge>
            )}
          </div>
        </div>
      </header>

      {/* Resilience Banners */}
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 pt-3 space-y-2">
        {joinConfig.listenOnly && !isMicrophoneEnabled && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-warning-border bg-warning-surface px-4 py-2.5 text-xs text-amber-900"
          >
            <MicOff className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Listen-only mode:</strong> Microphone access is
              unavailable, so your audio is muted. You can still hear the other
              participant and share your screen.
            </span>
          </div>
        )}

        {!canPlaybackAudio && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-warning-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-2.5 text-xs font-semibold text-amber-900">
              <Volume2 className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Your browser blocked automatic audio playback. Click to hear
                other participants.
              </span>
            </div>
            <Button
              variant="accent"
              size="xs"
              onClick={() => void handleEnableAudio()}
              leftIcon={<Volume2 className="h-3.5 w-3.5" />}
            >
              Click to enable audio
            </Button>
          </div>
        )}

        {connectionState === ConnectionState.Reconnecting &&
          !isDisconnectedStatus && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-warning-border bg-warning-surface px-4 py-2.5 text-xs font-semibold text-amber-900"
            >
              <Loader2 className="h-4 w-4 animate-spin shrink-0 text-amber-700" />
              <span>
                Network connection interrupted. Attempting to reconnect...
              </span>
            </div>
          )}

        {isDisconnectedStatus && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-xl border border-error-border bg-error-surface px-4 py-2.5 text-xs font-medium text-error-foreground sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-error" />
              <span>
                {disconnectState.connectionError ||
                  'Disconnected from the meeting room.'}
              </span>
            </div>
            <Button variant="outline" size="xs" onClick={onReturnToLobby}>
              Return to Lobby
            </Button>
          </div>
        )}
      </div>

      {/* Main Meeting Stage */}
      <main className="flex-1 flex flex-col mx-auto w-full max-w-7xl px-4 sm:px-6 py-4 min-h-0">
        {activeScreenShareTrack ? (
          /* Screen-Share Stage Layout */
          <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
            <div className="flex-1 flex flex-col rounded-2xl border border-border bg-surface shadow-xs overflow-hidden min-h-[340px]">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5 bg-surface">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Monitor className="h-4 w-4 text-primary" />
                  <span>
                    {activeScreenShareTrack.participant.isLocal
                      ? 'You are sharing your screen'
                      : `${sharerProfile?.name || 'Participant'} is sharing their screen`}
                  </span>
                </div>
              </div>

              <div className="flex-1 flex items-center justify-center bg-slate-100 p-2 overflow-hidden">
                <VideoTrack
                  trackRef={activeScreenShareTrack}
                  className="h-full w-full object-contain rounded-lg"
                />
              </div>
            </div>

            {/* Docked Participant Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 lg:w-72 shrink-0 content-start">
              <ParticipantPair
                localParticipant={localParticipant}
                remoteParticipant={remoteParticipant}
                otherExpectedParticipant={otherExpectedParticipant}
                meeting={joinConfig.meeting}
                compact
              />
            </div>
          </div>
        ) : (
          /* Clean 1-on-1 Audio-Only Layout */
          <div className="flex-1 flex items-center justify-center py-6">
            <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6">
              <ParticipantPair
                localParticipant={localParticipant}
                remoteParticipant={remoteParticipant}
                otherExpectedParticipant={otherExpectedParticipant}
                meeting={joinConfig.meeting}
              />
            </div>
          </div>
        )}
      </main>

      {/* Bottom Equal Controls Bar */}
      <footer className="border-t border-border bg-surface px-4 sm:px-6 py-4">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-3">
          {/* Mic Toggle + Device Switcher */}
          <div className="relative flex items-center" ref={micMenuRef}>
            <Button
              variant={isMicrophoneEnabled ? 'secondary' : 'outline'}
              size="md"
              disabled={isTogglingMic}
              onClick={() => void handleToggleMic()}
              leftIcon={
                isMicrophoneEnabled ? (
                  <Mic className="h-4 w-4 text-primary" />
                ) : (
                  <MicOff className="h-4 w-4 text-error" />
                )
              }
              className="rounded-r-none border-r-0"
            >
              {isMicrophoneEnabled ? 'Mute' : 'Unmute'}
            </Button>

            <button
              type="button"
              onClick={() => setIsMicMenuOpen((prev) => !prev)}
              aria-label="Switch microphone device"
              aria-expanded={isMicMenuOpen}
              className={cn(
                buttonClassName({
                  variant: isMicrophoneEnabled ? 'secondary' : 'outline',
                  size: 'md',
                }),
                'rounded-l-none px-2.5',
              )}
            >
              <ChevronUp className="h-4 w-4" />
            </button>

            {isMicMenuOpen && (
              <div
                role="menu"
                aria-label="Select microphone"
                className="absolute bottom-full left-0 mb-2 w-72 rounded-xl border border-border bg-surface p-1.5 shadow-lg z-30"
              >
                <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Select Microphone
                </p>
                {audioDevices.length === 0 ? (
                  <p className="px-2.5 py-2 text-xs text-muted">
                    No microphones detected
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto space-y-0.5">
                    {audioDevices.map((device, idx) => {
                      const isSelected = device.deviceId === selectedMicId;
                      return (
                        <button
                          key={device.deviceId}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          onClick={() =>
                            void handleSelectMicDevice(device.deviceId)
                          }
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 active:scale-[0.985] cursor-pointer',
                            isSelected
                              ? 'bg-teal-50 font-semibold text-teal-800'
                              : 'text-foreground hover:bg-slate-100',
                          )}
                        >
                          <span className="truncate">
                            {device.label || `Microphone ${idx + 1}`}
                          </span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Share / Stop Screen */}
          <Button
            variant={isScreenShareEnabled ? 'accent' : 'outline'}
            size="md"
            disabled={isTogglingScreen}
            onClick={() => void handleToggleScreenShare()}
            leftIcon={
              isScreenShareEnabled ? (
                <MonitorOff className="h-4 w-4" />
              ) : (
                <Monitor className="h-4 w-4 text-primary" />
              )
            }
          >
            {isScreenShareEnabled ? 'Stop Sharing' : 'Share Screen'}
          </Button>

          {/* Leave Meeting */}
          <Button
            variant="danger"
            size="md"
            loading={isLeaving}
            onClick={() => void handleLeave()}
            leftIcon={<PhoneOff className="h-4 w-4" />}
          >
            Leave
          </Button>
        </div>
      </footer>
    </div>
  );
}

export function InCallRoom({
  joinConfig,
  currentUserId,
  onLeave,
  onReturnToLobby,
}: InCallRoomProps) {
  const toast = useToast();
  const isIntentionalLeaveRef = useRef<boolean>(false);
  const hasCompletedLeaveRef = useRef<boolean>(false);

  const [disconnectState, setDisconnectState] = useState<DisconnectState>({
    hasUnexpectedDisconnect: false,
    reason: undefined,
    connectionError: null,
  });

  const completeLeave = useCallback(() => {
    if (hasCompletedLeaveRef.current) return;
    hasCompletedLeaveRef.current = true;
    onLeave();
  }, [onLeave]);

  const handleIntentionalLeave = useCallback(() => {
    isIntentionalLeaveRef.current = true;
  }, []);

  const handleDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (isIntentionalLeaveRef.current) {
        completeLeave();
        return;
      }
      setDisconnectState((prev) => ({
        ...prev,
        hasUnexpectedDisconnect: true,
        reason,
      }));
    },
    [completeLeave],
  );

  const handleError = useCallback((err: Error) => {
    setDisconnectState((prev) => ({
      ...prev,
      connectionError: err.message || 'An unexpected media error occurred.',
    }));
  }, []);

  const handleMediaDeviceFailure = useCallback(
    (failure?: MediaDeviceFailure, kind?: MediaDeviceKind) => {
      const deviceLabel = kind === 'audioinput' ? 'microphone' : 'media device';
      toast.warning(
        `Could not access your ${deviceLabel}${failure ? ` (${failure})` : ''}.`,
      );
    },
    [toast],
  );

  const initialAudioOption =
    joinConfig.listenOnly || joinConfig.initialMuted
      ? false
      : joinConfig.selectedAudioDeviceId
        ? { deviceId: joinConfig.selectedAudioDeviceId }
        : true;

  return (
    <LiveKitRoom
      serverUrl={joinConfig.livekitUrl}
      token={joinConfig.token}
      connect={true}
      audio={initialAudioOption}
      video={false}
      options={{
        audioCaptureDefaults: joinConfig.selectedAudioDeviceId
          ? { deviceId: joinConfig.selectedAudioDeviceId }
          : undefined,
      }}
      onDisconnected={handleDisconnected}
      onError={handleError}
      onMediaDeviceFailure={handleMediaDeviceFailure}
    >
      <MeetingRoomStage
        joinConfig={joinConfig}
        currentUserId={currentUserId}
        disconnectState={disconnectState}
        onIntentionalLeave={handleIntentionalLeave}
        onForceLeave={completeLeave}
        onReturnToLobby={onReturnToLobby}
      />
    </LiveKitRoom>
  );
}
