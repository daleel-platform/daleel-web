import { useCallback, useContext, useEffect } from 'react';
import { MessagingContext } from '@/features/chat/context/messaging-context';
import type { Message } from '@/features/chat/types/chat.types';

export function useChatSocket({
  conversationId,
}: {
  conversationId: string | null;
}): {
  sendMessage: (content: string) => Promise<Message>;
  isConnected: boolean;
  visibleIncomingMessageId?: string;
} {
  const connection = useContext(MessagingContext);
  if (!connection) throw new Error('MessagingProvider is required');
  const { setActiveConversation, sendMessage: send, isConnected } = connection;
  useEffect(() => {
    setActiveConversation(conversationId);
    return () => setActiveConversation(null);
  }, [conversationId, setActiveConversation]);
  const sendMessage = useCallback(
    (content: string) => {
      if (!conversationId)
        return Promise.reject(new Error('No conversation selected'));
      return send(conversationId, content);
    },
    [conversationId, send],
  );
  return {
    sendMessage,
    isConnected,
    visibleIncomingMessageId: connection.visibleIncomingMessageId,
  };
}
