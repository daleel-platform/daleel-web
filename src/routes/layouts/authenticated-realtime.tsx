import type { ReactNode } from 'react';
import { MessagingProvider } from '@/features/chat/context/messaging-provider';
import { useNotificationSocket } from '@/features/notifications/hooks/use-notification-socket';

interface AuthenticatedRealtimeProps {
  userId: string;
  children: ReactNode;
}

export function AuthenticatedRealtime({
  userId,
  children,
}: AuthenticatedRealtimeProps) {
  const onSocket = useNotificationSocket();
  return (
    <MessagingProvider userId={userId} onSocket={onSocket}>
      {children}
    </MessagingProvider>
  );
}
