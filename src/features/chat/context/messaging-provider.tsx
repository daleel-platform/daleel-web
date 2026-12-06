import type { ReactNode } from 'react';
import { MessagingContext } from '@/features/chat/context/messaging-context';
import { useMessagingConnection } from '@/features/chat/hooks/use-messaging-connection';
import { useUnreadCount } from '@/features/chat/hooks/use-unread-count';

export function MessagingProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const connection = useMessagingConnection({ userId });
  useUnreadCount();
  return (
    <MessagingContext.Provider value={connection}>
      {children}
    </MessagingContext.Provider>
  );
}
