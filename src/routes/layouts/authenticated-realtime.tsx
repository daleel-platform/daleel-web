import type { ReactNode } from 'react';
import { MessagingProvider } from '@/features/chat/context/messaging-provider';
import { useNotificationSocket } from '@/features/notifications/hooks/use-notification-socket';

export function AuthenticatedRealtime({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const onSocket = useNotificationSocket();
  return (
    <MessagingProvider userId={userId} onSocket={onSocket}>
      {children}
    </MessagingProvider>
  );
}
