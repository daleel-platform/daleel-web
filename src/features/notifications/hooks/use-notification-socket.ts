import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import {
  refreshNotifications,
  useNotificationUnreadCount,
} from '@/features/notifications/hooks/use-notifications';

// Observer subscriptions on the existing socket; this feature never creates a socket.
export function useNotificationSocket(): (socket: Socket) => () => void {
  const client = useQueryClient();
  useNotificationUnreadCount();
  return useCallback(
    (socket: Socket) => {
      let disposed = false;
      let running = false;
      let dirty = false;
      const refresh = async () => {
        dirty = true;
        if (running) return;
        running = true;
        try {
          while (dirty && !disposed) {
            dirty = false;
            await refreshNotifications(client);
          }
        } finally {
          running = false;
        }
      };
      const listener = () => {
        void refresh();
      };
      const events = [
        'connect',
        'notificationCreated',
        'notificationRead',
        'notificationsReadAll',
      ];
      events.forEach((event) => socket.on(event, listener));
      return () => {
        disposed = true;
        events.forEach((event) => socket.off(event, listener));
      };
    },
    [client],
  );
}
