import { useParams } from 'react-router';
import { useCurrentUser } from '@/features/auth/hooks/use-current-user';
import { MeetingRoomFlow } from '@/features/meetings/components/meeting-room-flow';
import { usePageTitle } from '@/hooks/use-page-title';

export function MeetingRoomPage() {
  usePageTitle('Meeting Room');
  const { id = '' } = useParams<{ id: string }>();
  const { data: currentUser } = useCurrentUser();

  return <MeetingRoomFlow meetingId={id} currentUser={currentUser} />;
}
