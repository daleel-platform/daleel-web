import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import {
  getNotifications,
  getNotificationUnreadCount,
  readNotification,
  readAllNotifications,
} from '@/features/notifications/api/notifications.api';
vi.mock('@/features/notifications/api/notifications.api', () => ({
  getNotifications: vi.fn(),
  getNotificationUnreadCount: vi.fn(),
  readNotification: vi.fn(),
  readAllNotifications: vi.fn(),
}));
const item = {
  id: 'one',
  type: 'SYSTEM' as const,
  title: 'Session confirmed',
  body: 'Your session is ready',
  link: '/sessions/one',
  metadata: null,
  readAt: null,
  createdAt: '2026-12-01T00:00:00Z',
};
function Location() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <NotificationBell />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getNotificationUnreadCount).mockResolvedValue({ unreadCount: 1 });
  vi.mocked(getNotifications).mockResolvedValue({
    items: [item],
    hasMore: false,
    nextCursor: null,
  });
  vi.mocked(readNotification).mockResolvedValue({
    notificationId: 'one',
    readAt: 'now',
  });
  vi.mocked(readAllNotifications).mockResolvedValue({ readAt: 'now' });
});
afterEach(cleanup);
describe('Notification bell', () => {
  it('hides the zero badge and supports Escape with focus restored', async () => {
    vi.mocked(getNotificationUnreadCount).mockResolvedValue({ unreadCount: 0 });
    setup();
    const bell = screen.getByRole('button', { name: 'Notifications' });
    fireEvent.click(bell);
    const panel = screen.getByRole('region', { name: 'Notifications' });
    expect(bell.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByRole('region')).toBeNull();
    expect(document.activeElement).toBe(bell);
    expect(bell.textContent).not.toContain('0');
  });
  it('marks a notification as read before navigating to its internal destination', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(
      await screen.findByRole('button', { name: /Session confirmed/ }),
    );
    await waitFor(() =>
      expect(readNotification).toHaveBeenCalledWith('one', expect.anything()),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe('/sessions/one'),
    );
  });
  it('shows a failed read and stays on the page without pretending it was read', async () => {
    vi.mocked(readNotification).mockRejectedValue(new Error('offline'));
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(
      await screen.findByRole('button', { name: /Session confirmed/ }),
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/');
    expect(screen.getByLabelText('Unread')).toBeTruthy();
  });
  it('provides an empty state', async () => {
    vi.mocked(getNotifications).mockResolvedValue({
      items: [],
      hasMore: false,
      nextCursor: null,
    });
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(await screen.findByText('You’re all caught up.')).toBeTruthy();
  });
  it('provides a retry for failed list requests', async () => {
    vi.mocked(getNotifications).mockRejectedValueOnce(new Error('offline'));
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Session confirmed')).toBeTruthy();
  });
  it('deduplicates overlapping pages and exposes the load older action', async () => {
    vi.mocked(getNotifications)
      .mockResolvedValueOnce({
        items: [item],
        hasMore: true,
        nextCursor: 'one',
      })
      .mockResolvedValueOnce({
        items: [item, { ...item, id: 'two', title: 'Older notification' }],
        hasMore: false,
        nextCursor: null,
      });
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Load older notifications' }),
    );
    expect(await screen.findByText('Older notification')).toBeTruthy();
    expect(screen.getAllByText('Session confirmed')).toHaveLength(1);
  });
});
