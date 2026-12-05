import { useCurrentUser } from '@/features/auth/hooks/use-current-user';
import { MeetingsListView } from '@/features/meetings/components/meetings-list-view';
import { usePageTitle } from '@/hooks/use-page-title';

export function MeetingsPage() {
  usePageTitle('Meetings');
  const { data: currentUser } = useCurrentUser();

  return <MeetingsListView currentUser={currentUser} />;
}
