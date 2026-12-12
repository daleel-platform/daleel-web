import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { getUnreadCount } from '@/features/chat/api/chat.api';
import { chatQueryKeys } from '@/features/chat/hooks/query-keys';

export function useUnreadCount(): UseQueryResult<
  { totalUnread: number },
  Error
> {
  return useQuery({
    queryKey: chatQueryKeys.unreadCount(),
    queryFn: getUnreadCount,
  });
}
