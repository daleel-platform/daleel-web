import { useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { markConversationRead } from '@/features/chat/api/chat.api';
import { chatQueryKeys } from '@/features/chat/hooks/query-keys';

import type { Message } from '@/features/chat/types/chat.types';

// Bound each request to a displayed message, not the time the server handles it.
export function useConversationRead(
  conversationId: string | null,
  messages: Pick<Message, 'id' | 'senderId' | 'isDeleted'>[],
  userId: string | undefined,
  unreadCount: number,
  visibleIncomingMessageId: string | undefined,
  isConnected: boolean,
): void {
  const latestIncoming = messages.findLast(
    (message) => message.senderId !== userId && !message.isDeleted,
  );
  const lastMessageId =
    unreadCount > 0
      ? (latestIncoming?.id ?? messages.at(-1)?.id)
      : messages.find(
          (message) =>
            message.id === visibleIncomingMessageId && !message.isDeleted,
        )?.id;
  const queryClient = useQueryClient();
  const { mutateAsync: markRead } = useMutation({
    mutationFn: ({ id, messageId }: { id: string; messageId: string }) =>
      markConversationRead(id, messageId),
    retry: false,
  });
  const lastMarked = useRef<string | null>(null);
  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    const markVisible = () => {
      const key = `${conversationId}:${lastMessageId}`;
      if (
        !conversationId ||
        !lastMessageId ||
        document.visibilityState !== 'visible' ||
        inFlight ||
        lastMarked.current === key
      )
        return;
      inFlight = true;
      void markRead({ id: conversationId, messageId: lastMessageId })
        .then(() => {
          if (disposed) return;
          lastMarked.current = key;
          void queryClient.invalidateQueries({
            queryKey: chatQueryKeys.conversations(),
          });
          void queryClient.invalidateQueries({
            queryKey: chatQueryKeys.unreadCount(),
          });
        })
        .catch(() => {
          if (disposed) return;
          void queryClient.invalidateQueries({
            queryKey: chatQueryKeys.conversations(),
          });
          void queryClient.invalidateQueries({
            queryKey: chatQueryKeys.unreadCount(),
          });
          // Retry on reconnect, focus/visibility, or the next displayed message.
        })
        .finally(() => {
          inFlight = false;
        });
    };
    markVisible();
    document.addEventListener('visibilitychange', markVisible);
    window.addEventListener('focus', markVisible);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', markVisible);
      window.removeEventListener('focus', markVisible);
    };
  }, [conversationId, lastMessageId, isConnected, queryClient, markRead]);
}
