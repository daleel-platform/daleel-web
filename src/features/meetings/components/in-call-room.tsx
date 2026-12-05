import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useConnectionState,
  useIsSpeaking,
  useLocalParticipant,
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
  type RoomOptions,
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
  RefreshCw,
  Users,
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
import { useAudioInputDevices } from '@/features/meetings/hooks/use-audio-input-devices';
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

interface ParticipantTileProps {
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

function formatCallDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function isBenignDisconnectError(err: Error): boolean {
  const msg = err.message.toLowerCase();
  return (
    msg.includes('client initiated disconnect') ||
    msg.includes('aborted') ||
    msg.includes('cancelled') ||
    msg.includes('canceled')
  );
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

function ParticipantTile({
  participant,
  meeting,
  isLocal,
  compact = false,
}: ParticipantTileProps) {
  const isSpeaking = useIsSpeaking(participant);
  const { isMuted: isTrackMuted } = useTrackMutedIndicator({
    participant,
    source: Track.Source.Microphone,
  });

  const isMicMuted = !participant.isMicrophoneEnabled || isTrackMuted;
  const isActiveSpeaker = isSpeaking && !isMicMuted;
  const profile = resolveParticipantProfile(participant, meeting);

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden rounded-3xl border bg-surface transition-all duration-200 select-none',
        compact ? 'min-h-[152px] p-4' : 'h-full min-h-[240px] p-6',
        isActiveSpeaker
          ? 'border-primary ring-2 ring-teal-600/25 shadow-md'
          : 'border-border shadow-xs',
      )}
    >
      {/* Subtle Daleel teal radial glow behind speaking avatar */}
      <div
        className={cn(
          'pointer-events-none absolute inset-0 transition-opacity duration-300 bg-[radial-gradient(circle_at_center,rgba(15,118,110,0.11)_0%,transparent_65%)]',
          isActiveSpeaker ? 'opacity-100' : 'opacity-35',
        )}
        aria-hidden="true"
      />

      {/* Top-right compact audio indicator */}
      <div className="absolute top-3.5 right-3.5 z-10">
        {isMicMuted ? (
          <span
            title="Muted"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 shadow-2xs"
          >
            <MicOff className="h-3.5 w-3.5" />
            <span className="sr-only">Muted</span>
          </span>
        ) : (
          <span
            title={isActiveSpeaker ? 'Speaking' : 'Microphone on'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              isActiveSpeaker
                ? 'border-teal-300 bg-teal-50 text-teal-800'
                : 'border-border bg-background/85 text-muted',
            )}
          >
            <Mic className="h-3 w-3" />
            {isActiveSpeaker && !compact && <span>Speaking</span>}
          </span>
        )}
      </div>

      {/* Centered Avatar + Concentric Speaking Pulse */}
      <div className="relative flex items-center justify-center">
        {isActiveSpeaker && (
          <>
            <span
              className={cn(
                'absolute rounded-full bg-teal-500/20 animate-[ping_1.8s_cubic-bezier(0,0,0.2,1)_infinite]',
                compact ? 'h-16 w-16' : 'h-28 w-28',
              )}
              aria-hidden="true"
            />
            <span
              className={cn(
                'absolute rounded-full border-2 border-primary/40 bg-teal-500/10 transition-transform duration-150 scale-110',
                compact ? 'h-16 w-16' : 'h-28 w-28',
              )}
              aria-hidden="true"
            />
          </>
        )}
        <Avatar
          name={profile.name}
          src={profile.avatarUrl ?? undefined}
          size={compact ? 'lg' : '2xl'}
          className={cn(
            'relative shadow-sm ring-4 ring-surface transition-transform duration-150',
            isActiveSpeaker && 'scale-[1.03]',
          )}
        />
      </div>

      {/* Bottom-left Google Meet-style frosted name pill */}
      <div className="absolute bottom-3.5 left-3.5 z-10 max-w-[calc(100%-2rem)]">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/90 px-3 py-1 text-xs font-semibold text-foreground shadow-2xs backdrop-blur-sm truncate">
          <span className="truncate">{profile.name}</span>
          {isLocal && (
            <span className="shrink-0 text-[11px] font-medium text-primary">
              (You)
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

interface WaitingParticipantTileProps {
  otherParticipant: MeetingParticipant;
  compact?: boolean;
}

function WaitingParticipantTile({
  otherParticipant,
  compact = false,
}: WaitingParticipantTileProps) {
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed border-border-strong bg-surface/65 text-center select-none',
        compact ? 'min-h-[152px] p-4' : 'h-full min-h-[240px] p-6',
      )}
    >
      <Avatar
        name={otherParticipant.name}
        src={otherParticipant.avatarUrl ?? undefined}
        size={compact ? 'lg' : '2xl'}
        className="opacity-65"
      />

      <p className="mt-4 text-xs font-medium text-muted flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
        <span>Waiting for {otherParticipant.name}...</span>
      </p>

      <div className="absolute bottom-3.5 left-3.5 max-w-[calc(100%-2rem)]">
        <span className="inline-flex items-center rounded-full border border-border/70 bg-background/85 px-3 py-1 text-xs font-semibold text-muted truncate">
          {otherParticipant.name}
        </span>
      </div>
    </div>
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
      <ParticipantTile
        participant={localParticipant}
        meeting={meeting}
        isLocal
        compact={compact}
      />
      {remoteParticipant ? (
        <ParticipantTile
          participant={remoteParticipant}
          meeting={meeting}
          isLocal={false}
          compact={compact}
        />
      ) : (
        <WaitingParticipantTile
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
  hasConnectedOnce: boolean;
  disconnectState: DisconnectState;
  onIntentionalLeave: () => void;
  onForceLeave: () => void;
  onReturnToLobby: () => void;
}

function MeetingRoomStage({
  joinConfig,
  currentUserId,
  hasConnectedOnce,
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
    hasUnlabeledDevices,
    isLoading: isLoadingDevices,
    refreshDevices,
  } = useAudioInputDevices();

  const [activeDeviceId, setActiveDeviceId] = useState<string>(
    () =>
      room.getActiveDevice('audioinput') ||
      joinConfig.selectedAudioDeviceId ||
      '',
  );
  const [canPlaybackAudio, setCanPlaybackAudio] = useState<boolean>(
    () => room.canPlaybackAudio,
  );
  const [isMicMenuOpen, setIsMicMenuOpen] = useState<boolean>(false);
  const [isTogglingMic, setIsTogglingMic] = useState<boolean>(false);
  const [isTogglingScreen, setIsTogglingScreen] = useState<boolean>(false);
  const [isLeaving, setIsLeaving] = useState<boolean>(false);
  const [isListenOnly, setIsListenOnly] = useState<boolean>(
    joinConfig.listenOnly,
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const micMenuRef = useRef<HTMLDivElement | null>(null);
  const leaveFallbackTimerRef = useRef<number | null>(null);
  const isStartingScreenShareRef = useRef<boolean>(false);
  const remoteScreenShareDuringStartRef = useRef<boolean>(false);
  const localScreenShareStartedAtRef = useRef<number | null>(null);

  // Gracefully disconnect on pagehide (actual tab close/unload) so the remote participant updates immediately
  useEffect(() => {
    const handlePageHide = () => {
      void room.disconnect(true);
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [room]);

  // Call duration timer once connected
  useEffect(() => {
    if (!hasConnectedOnce) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasConnectedOnce]);

  // Listen to AudioPlaybackStatusChanged & ActiveDeviceChanged
  useEffect(() => {
    const syncPlayback = () => {
      setCanPlaybackAudio(room.canPlaybackAudio);
    };

    const handlePlaybackChanged = (playing: boolean) => {
      setCanPlaybackAudio(playing);
    };

    const handleActiveDeviceChanged = (
      kind: MediaDeviceKind,
      deviceId: string,
    ) => {
      if (kind === 'audioinput' && deviceId) {
        setActiveDeviceId(deviceId);
      }
    };

    syncPlayback();
    room.on(RoomEvent.AudioPlaybackStatusChanged, handlePlaybackChanged);
    room.on(RoomEvent.Connected, syncPlayback);
    room.on(RoomEvent.ActiveDeviceChanged, handleActiveDeviceChanged);

    return () => {
      room.off(RoomEvent.AudioPlaybackStatusChanged, handlePlaybackChanged);
      room.off(RoomEvent.Connected, syncPlayback);
      room.off(RoomEvent.ActiveDeviceChanged, handleActiveDeviceChanged);
    };
  }, [room]);

  // Refresh device list when mic is enabled (browser exposes labels once permission is granted)
  useEffect(() => {
    if (isMicrophoneEnabled) {
      void refreshDevices();
    }
  }, [isMicrophoneEnabled, refreshDevices]);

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

  // Close mic device menu when clicking outside or pressing Escape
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
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMicMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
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

  const handleToggleMicMenu = () => {
    setIsMicMenuOpen((prev) => {
      const next = !prev;
      if (next) {
        void refreshDevices();
      }
      return next;
    });
  };

  const handleRequestMicPermissionFromMenu = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const probeStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      probeStream.getTracks().forEach((track) => track.stop());
      setIsListenOnly(false);
      await refreshDevices();
    } catch (err) {
      toast.warning(getMicrophoneAccessErrorMessage(err, 'in-call'));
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
      const targetDeviceId = activeDeviceId || joinConfig.selectedAudioDeviceId;
      await localParticipant.setMicrophoneEnabled(
        nextEnabled,
        nextEnabled && targetDeviceId
          ? { deviceId: targetDeviceId }
          : undefined,
      );
      if (nextEnabled) {
        setIsListenOnly(false);
        void refreshDevices();
      }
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
      await room.switchActiveDevice('audioinput', deviceId);
      setActiveDeviceId(deviceId);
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
    }, 600);

    try {
      await room.disconnect(true);
      onForceLeave();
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

  // Never flash "Disconnected" during initial handshake or for non-fatal errors while connected
  const isDisconnectedStatus =
    (hasConnectedOnce && connectionState === ConnectionState.Disconnected) ||
    disconnectState.hasUnexpectedDisconnect ||
    (Boolean(disconnectState.connectionError) &&
      connectionState !== ConnectionState.Connected);

  const isConnectingStatus =
    !isDisconnectedStatus &&
    (connectionState === ConnectionState.Connecting ||
      (!hasConnectedOnce && connectionState === ConnectionState.Disconnected));

  const showListenOnlyBanner = isListenOnly && !isMicrophoneEnabled;
  const showAutoplayBanner = !canPlaybackAudio;
  const showReconnectingBanner =
    connectionState === ConnectionState.Reconnecting && !isDisconnectedStatus;
  const showDisconnectedBanner = isDisconnectedStatus;
  const hasAnyBanner =
    showListenOnlyBanner ||
    showAutoplayBanner ||
    showReconnectingBanner ||
    showDisconnectedBanner;

  const participantCount = remoteParticipant ? 2 : 1;

  return (
    <div className="h-screen w-screen overflow-hidden bg-background flex flex-col">
      <RoomAudioRenderer />

      {/* Minimal Top Bar */}
      <header className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 pt-3 pb-1">
        <div className="flex items-center gap-3 min-w-0">
          <DaleelLogo size="sm" />
          <div className="h-4 w-px bg-border hidden sm:block" />
          <p className="hidden sm:block truncate text-sm font-semibold text-foreground">
            Meeting with {otherExpectedParticipant.name}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {hasConnectedOnce && !isDisconnectedStatus && (
            <span className="hidden sm:inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground-secondary tabular-nums">
              {formatCallDuration(elapsedSeconds)}
            </span>
          )}

          {isDisconnectedStatus ? (
            <Badge
              variant="default"
              size="sm"
              className="border-error-border bg-error-surface text-error-foreground"
            >
              <AlertCircle className="h-3 w-3 text-error" />
              <span>Disconnected</span>
            </Badge>
          ) : isConnectingStatus ? (
            <Badge variant="default" size="sm">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Connecting...</span>
            </Badge>
          ) : connectionState === ConnectionState.Connected ? (
            <Badge variant="success" size="sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              <span>Live</span>
            </Badge>
          ) : (
            <Badge variant="warning" size="sm">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Reconnecting...</span>
            </Badge>
          )}
        </div>
      </header>

      {/* Compact Resilience Banners (only when active) */}
      {hasAnyBanner && (
        <div className="shrink-0 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-2 space-y-2">
          {showListenOnlyBanner && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-2xl border border-warning-border bg-warning-surface px-4 py-2 text-xs text-amber-900"
            >
              <MicOff className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                <strong>Listen-only mode:</strong> Your microphone is
                unavailable, so you are muted. You can still hear the other
                participant and share your screen.
              </span>
            </div>
          )}

          {showAutoplayBanner && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-warning-surface px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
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
                className="rounded-full"
              >
                Click to enable audio
              </Button>
            </div>
          )}

          {showReconnectingBanner && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-2xl border border-warning-border bg-warning-surface px-4 py-2 text-xs font-semibold text-amber-900"
            >
              <Loader2 className="h-4 w-4 animate-spin shrink-0 text-amber-700" />
              <span>
                Network connection interrupted. Attempting to reconnect...
              </span>
            </div>
          )}

          {showDisconnectedBanner && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-2xl border border-error-border bg-error-surface px-4 py-2.5 text-xs font-medium text-error-foreground sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-error" />
                <span>
                  {disconnectState.connectionError ||
                    'Disconnected from the meeting room.'}
                </span>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={onReturnToLobby}
                className="rounded-full"
              >
                Return to Lobby
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Main Google Meet Stage */}
      <main className="flex-1 min-h-0 w-full max-w-7xl mx-auto px-4 sm:px-6 py-3 flex">
        {activeScreenShareTrack ? (
          /* Google Meet Presentation Layout */
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 w-full">
            <div className="relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden rounded-3xl border border-border bg-slate-100/90 shadow-xs">
              {/* Floating Presenter Bar */}
              <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
                <span className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-border bg-surface/95 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-sm backdrop-blur-md">
                  <Monitor className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {activeScreenShareTrack.participant.isLocal
                      ? 'You are presenting'
                      : `${sharerProfile?.name || 'Participant'} is presenting`}
                  </span>
                </span>

                {activeScreenShareTrack.participant.isLocal && (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={isTogglingScreen}
                    onClick={() => void handleToggleScreenShare()}
                    leftIcon={<MonitorOff className="h-3.5 w-3.5" />}
                    className="pointer-events-auto rounded-full bg-surface/95 shadow-sm backdrop-blur-md"
                  >
                    Stop presenting
                  </Button>
                )}
              </div>

              <div className="flex-1 min-h-0 flex items-center justify-center p-2">
                <VideoTrack
                  trackRef={activeScreenShareTrack}
                  className="h-full w-full object-contain rounded-2xl"
                />
              </div>
            </div>

            {/* Docked Participant Sidebar / Strip */}
            <div className="shrink-0 grid grid-cols-2 lg:flex lg:flex-col gap-3 lg:w-72">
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
          /* Google Meet 1-on-1 Full-Height Two-Tile Layout */
          <div className="flex-1 min-h-0 w-full max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            <ParticipantPair
              localParticipant={localParticipant}
              remoteParticipant={remoteParticipant}
              otherExpectedParticipant={otherExpectedParticipant}
              meeting={joinConfig.meeting}
            />
          </div>
        )}
      </main>

      {/* Google Meet Floating Bottom Control Bar */}
      <footer className="shrink-0 px-4 sm:px-6 pb-4 pt-1">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          {/* Left Metadata (desktop) */}
          <div className="hidden md:flex items-center gap-2 min-w-[160px] text-xs font-medium text-muted">
            <span className="truncate">1-on-1 Mentorship</span>
          </div>

          {/* Center Floating Control Dock */}
          <div className="mx-auto flex items-center gap-2.5 rounded-full border border-border bg-surface/95 px-3 py-2 shadow-lg backdrop-blur-md">
            {/* Split Mic Toggle + Device Picker */}
            <div
              className="relative flex items-center rounded-full border border-border bg-background p-0.5"
              ref={micMenuRef}
            >
              <button
                type="button"
                disabled={isTogglingMic}
                onClick={() => void handleToggleMic()}
                aria-label={
                  isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'
                }
                title={isMicrophoneEnabled ? 'Mute' : 'Unmute'}
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 active:scale-[0.985] cursor-pointer disabled:opacity-50',
                  isMicrophoneEnabled
                    ? 'bg-surface text-foreground hover:bg-teal-50 hover:text-primary'
                    : 'bg-red-600 text-white hover:bg-red-700 shadow-xs',
                )}
              >
                {isMicrophoneEnabled ? (
                  <Mic className="h-5 w-5" />
                ) : (
                  <MicOff className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleMicMenu}
                aria-label="Switch microphone device"
                aria-expanded={isMicMenuOpen}
                title="Microphone settings"
                className={cn(
                  'flex h-11 w-8 items-center justify-center rounded-full text-foreground-secondary transition-all duration-150 hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 active:scale-[0.985] cursor-pointer',
                  isMicMenuOpen && 'bg-surface text-primary',
                )}
              >
                <ChevronUp
                  className={cn(
                    'h-4 w-4 transition-transform duration-150',
                    isMicMenuOpen && 'rotate-180',
                  )}
                />
              </button>

              {isMicMenuOpen && (
                <div
                  role="menu"
                  aria-label="Select microphone"
                  className="absolute bottom-full left-0 sm:left-1/2 sm:-translate-x-1/2 mb-3 w-72 rounded-2xl border border-border bg-surface p-2 shadow-xl z-40"
                >
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Microphone
                    </p>
                    <button
                      type="button"
                      onClick={() => void refreshDevices()}
                      aria-label="Refresh microphone list"
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-slate-100 hover:text-foreground transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 active:scale-[0.985] cursor-pointer"
                    >
                      <RefreshCw
                        className={cn(
                          'h-3 w-3',
                          isLoadingDevices && 'animate-spin',
                        )}
                      />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {audioDevices.length === 0 ? (
                    <div className="px-2.5 py-2 space-y-2">
                      <p className="text-xs text-muted">
                        {hasUnlabeledDevices
                          ? 'Microphone permission is needed to list your input devices.'
                          : 'No microphones detected.'}
                      </p>
                      {hasUnlabeledDevices && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            void handleRequestMicPermissionFromMenu()
                          }
                          leftIcon={<Mic className="h-3.5 w-3.5" />}
                        >
                          Allow microphone access
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto space-y-0.5">
                      {audioDevices.map((device) => {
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
                              'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 active:scale-[0.985] cursor-pointer',
                              isSelected
                                ? 'bg-teal-50 font-semibold text-teal-800'
                                : 'text-foreground hover:bg-slate-100',
                            )}
                          >
                            <span className="truncate">{device.label}</span>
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

            {/* Screen Share Toggle */}
            <button
              type="button"
              disabled={isTogglingScreen}
              onClick={() => void handleToggleScreenShare()}
              aria-label={
                isScreenShareEnabled ? 'Stop sharing screen' : 'Share screen'
              }
              title={
                isScreenShareEnabled ? 'Stop sharing screen' : 'Share screen'
              }
              className={cn(
                'flex h-11 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 active:scale-[0.985] cursor-pointer disabled:opacity-50',
                isScreenShareEnabled
                  ? 'border-primary bg-primary text-white hover:bg-primary-hover shadow-xs'
                  : 'border-border bg-background text-foreground hover:bg-teal-50 hover:border-teal-200 hover:text-primary',
              )}
            >
              {isScreenShareEnabled ? (
                <>
                  <MonitorOff className="h-4 w-4" />
                  <span className="hidden sm:inline">Stop sharing</span>
                </>
              ) : (
                <>
                  <Monitor className="h-4 w-4" />
                  <span className="hidden sm:inline">Share Screen</span>
                </>
              )}
            </button>

            {/* Leave Call Pill */}
            <button
              type="button"
              disabled={isLeaving}
              onClick={() => void handleLeave()}
              aria-label="Leave meeting"
              title="Leave meeting"
              className="flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-xs font-semibold text-white shadow-sm transition-all duration-150 hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 active:scale-[0.985] cursor-pointer disabled:opacity-70"
            >
              {isLeaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PhoneOff className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>

          {/* Right Participant Count (desktop) */}
          <div className="hidden md:flex items-center justify-end min-w-[160px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground-secondary">
              <Users className="h-3.5 w-3.5 text-primary" />
              <span>{participantCount} in call</span>
            </span>
          </div>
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

  const [hasConnectedOnce, setHasConnectedOnce] = useState<boolean>(false);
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

  const handleConnected = useCallback(() => {
    setHasConnectedOnce(true);
    setDisconnectState({
      hasUnexpectedDisconnect: false,
      reason: undefined,
      connectionError: null,
    });
  }, []);

  const handleDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (isIntentionalLeaveRef.current) {
        completeLeave();
        return;
      }
      // React StrictMode double-mounts LiveKitRoom in dev, triggering a
      // CLIENT_INITIATED disconnect on the discarded first Room instance.
      if (reason === DisconnectReason.CLIENT_INITIATED) {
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
    if (isIntentionalLeaveRef.current || isBenignDisconnectError(err)) {
      return;
    }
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

  const initialAudioOption = useMemo(
    () =>
      joinConfig.listenOnly || joinConfig.initialMuted
        ? false
        : joinConfig.selectedAudioDeviceId
          ? { deviceId: joinConfig.selectedAudioDeviceId }
          : true,
    [
      joinConfig.initialMuted,
      joinConfig.listenOnly,
      joinConfig.selectedAudioDeviceId,
    ],
  );

  const roomOptions = useMemo<RoomOptions>(
    () => ({
      audioCaptureDefaults: joinConfig.selectedAudioDeviceId
        ? { deviceId: joinConfig.selectedAudioDeviceId }
        : undefined,
    }),
    [joinConfig.selectedAudioDeviceId],
  );

  return (
    <LiveKitRoom
      serverUrl={joinConfig.livekitUrl}
      token={joinConfig.token}
      connect={true}
      audio={initialAudioOption}
      video={false}
      options={roomOptions}
      onConnected={handleConnected}
      onDisconnected={handleDisconnected}
      onError={handleError}
      onMediaDeviceFailure={handleMediaDeviceFailure}
    >
      <MeetingRoomStage
        joinConfig={joinConfig}
        currentUserId={currentUserId}
        hasConnectedOnce={hasConnectedOnce}
        disconnectState={disconnectState}
        onIntentionalLeave={handleIntentionalLeave}
        onForceLeave={completeLeave}
        onReturnToLobby={onReturnToLobby}
      />
    </LiveKitRoom>
  );
}
