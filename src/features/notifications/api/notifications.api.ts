import { apiClient } from '@/api/client';
import type { NotificationPage } from '@/features/notifications/types/notification.types';

export function getNotifications(cursor?: string): Promise<NotificationPage> {
  return apiClient.get('/notifications', {
    params: { limit: 20, ...(cursor ? { cursor } : {}) },
  });
}
export function getNotificationUnreadCount(): Promise<{ unreadCount: number }> {
  return apiClient.get('/notifications/unread-count');
}
export function readNotification(
  id: string,
): Promise<{ notificationId: string; readAt: string }> {
  return apiClient.patch(`/notifications/${id}/read`);
}
export function readAllNotifications(): Promise<{ readAt: string }> {
  return apiClient.patch('/notifications/read-all');
}
