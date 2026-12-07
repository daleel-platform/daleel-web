import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
  type UseMutationResult,
} from '@tanstack/react-query';
import {
  getNotifications,
  getNotificationUnreadCount,
  readNotification,
  readAllNotifications,
} from '@/features/notifications/api/notifications.api';
import { notificationKeys } from '@/features/notifications/hooks/query-keys';
import type { NotificationPage } from '@/features/notifications/types/notification.types';

export async function refreshNotifications(client: QueryClient): Promise<void> {
  // An initial pending fetch may have taken its snapshot before the event.
  // Wait for it, then guarantee an authoritative fetch after the event.
  await client.invalidateQueries(
    { queryKey: notificationKeys.all },
    { cancelRefetch: false },
  );
  await client.invalidateQueries({ queryKey: notificationKeys.all });
}

export function useNotifications(
  open: boolean,
): UseInfiniteQueryResult<InfiniteData<NotificationPage>, Error> {
  return useInfiniteQuery({
    queryKey: notificationKeys.list,
    queryFn: ({ pageParam }) => getNotifications(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) =>
      page.hasMore ? (page.nextCursor ?? undefined) : undefined,
    enabled: open,
  });
}

export function useNotificationUnreadCount(): UseQueryResult<
  { unreadCount: number },
  Error
> {
  return useQuery({
    queryKey: notificationKeys.count,
    queryFn: getNotificationUnreadCount,
  });
}

export function useNotificationActions(): {
  read: UseMutationResult<
    { notificationId: string; readAt: string },
    Error,
    string
  >;
  readAll: UseMutationResult<{ readAt: string }, Error, void>;
} {
  const client = useQueryClient();
  const onSuccess = () => refreshNotifications(client);
  const read = useMutation({ mutationFn: readNotification, onSuccess });
  const readAll = useMutation({ mutationFn: readAllNotifications, onSuccess });
  return { read, readAll };
}
