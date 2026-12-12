import type { ReactNode } from 'react';
import type { Socket } from 'socket.io-client';
import { MessagingContext } from '@/features/chat/context/messaging-context';
import { useMessagingConnection } from '@/features/chat/hooks/use-messaging-connection';
import { useUnreadCount } from '@/features/chat/hooks/use-unread-count';

interface MessagingProviderProps {
  userId: string;
  children: ReactNode;
  onSocket?: (socket: Socket) => () => void;
}

export function MessagingProvider({
  userId,
  children,
  onSocket,
}: MessagingProviderProps) {
  const connection = useMessagingConnection({ userId, onSocket });
  useUnreadCount();
  return (
    <MessagingContext.Provider value={connection}>
      {children}
    </MessagingContext.Provider>
  );
}
