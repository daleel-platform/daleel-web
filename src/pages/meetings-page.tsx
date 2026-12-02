import { MeetingsListView } from '@/features/meetings/components/meetings-list-view';
import { usePageTitle } from '@/hooks/use-page-title';

export function MeetingsPage() {
  usePageTitle('Meetings');
  return <MeetingsListView />;
}
