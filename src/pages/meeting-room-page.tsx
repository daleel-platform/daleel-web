import { useParams } from 'react-router';
import { MeetingRoomFlow } from '@/features/meetings/components/meeting-room-flow';
import { usePageTitle } from '@/hooks/use-page-title';

export function MeetingRoomPage() {
  usePageTitle('Meeting Room');
  const { id = '' } = useParams<{ id: string }>();

  return <MeetingRoomFlow meetingId={id} />;
}
