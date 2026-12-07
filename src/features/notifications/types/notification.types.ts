export interface Notification {
  id: string;
  type:
    | 'SESSION_BOOKED'
    | 'SESSION_CONFIRMED'
    | 'SESSION_CANCELLED'
    | 'SESSION_REMINDER'
    | 'REVIEW_RECEIVED'
    | 'SYSTEM';
  title: string;
  body: string;
  link: string | null;
  metadata: unknown;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: Notification[];
  nextCursor: string | null;
  hasMore: boolean;
}
