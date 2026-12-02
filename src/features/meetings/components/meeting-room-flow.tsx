import { useState } from 'react';
import { InCallRoom } from '@/features/meetings/components/in-call-room';
import { PostCallScreen } from '@/features/meetings/components/post-call-screen';
import { PreJoinLobby } from '@/features/meetings/components/pre-join-lobby';
import { useMeeting } from '@/features/meetings/hooks/use-meetings';
import type {
  MeetingCurrentUser,
  MeetingJoinConfig,
} from '@/features/meetings/types/meeting.types';

export interface MeetingRoomFlowProps {
  meetingId: string;
  currentUser?: MeetingCurrentUser;
}

type MeetingStage = 'pre-join' | 'in-call' | 'post-call';

export function MeetingRoomFlow({
  meetingId,
  currentUser,
}: MeetingRoomFlowProps) {
  const { data: meeting, isLoading, error, refetch } = useMeeting(meetingId);

  const [stage, setStage] = useState<MeetingStage>('pre-join');
  const [joinConfig, setJoinConfig] = useState<MeetingJoinConfig | null>(null);

  const handleJoined = (config: MeetingJoinConfig) => {
    setJoinConfig(config);
    setStage('in-call');
  };

  const handleLeave = () => {
    setJoinConfig(null);
    setStage('post-call');
    void refetch();
  };

  const handleReturnToLobby = () => {
    setJoinConfig(null);
    setStage('pre-join');
    void refetch();
  };

  if (stage === 'in-call' && joinConfig) {
    return (
      <InCallRoom
        joinConfig={joinConfig}
        currentUserId={currentUser?.id}
        onLeave={handleLeave}
        onReturnToLobby={handleReturnToLobby}
      />
    );
  }

  if (stage === 'post-call') {
    return (
      <PostCallScreen
        meeting={meeting}
        currentUserId={currentUser?.id}
        onRejoin={handleReturnToLobby}
      />
    );
  }

  return (
    <PreJoinLobby
      meetingId={meetingId}
      meeting={meeting}
      currentUser={currentUser}
      isLoading={isLoading}
      error={error}
      onRetry={() => void refetch()}
      onJoined={handleJoined}
    />
  );
}
