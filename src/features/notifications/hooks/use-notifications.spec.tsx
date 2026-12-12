import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useNotifications,
  useNotificationActions,
} from '@/features/notifications/hooks/use-notifications';
import { useNotificationSocket } from '@/features/notifications/hooks/use-notification-socket';
import { notificationKeys } from '@/features/notifications/hooks/query-keys';
import {
  getNotifications,
  getNotificationUnreadCount,
  readNotification,
  readAllNotifications,
} from '@/features/notifications/api/notifications.api';
import type { NotificationPage } from '@/features/notifications/types/notification.types';

vi.mock('@/features/notifications/api/notifications.api', () => ({
  getNotifications: vi.fn(),
  getNotificationUnreadCount: vi.fn(),
  readNotification: vi.fn(),
  readAllNotifications: vi.fn(),
}));
const item = {
  id: 'one',
  type: 'SYSTEM' as const,
  title: 'Title',
  body: 'Body',
  link: null,
  metadata: null,
  readAt: null,
  createdAt: '2026-12-01T00:00:00Z',
};
const page = { items: [item], hasMore: false, nextCursor: null };
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const listeners = new Map<string, () => void>();
  const socket = {
    on: vi.fn((event: string, listener: () => void) =>
      listeners.set(event, listener),
    ),
    off: vi.fn((event: string) => listeners.delete(event)),
  } as unknown as Socket;
  return { client, wrapper, socket, listeners };
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getNotifications).mockResolvedValue(page);
  vi.mocked(getNotificationUnreadCount).mockResolvedValue({ unreadCount: 1 });
  vi.mocked(readNotification).mockResolvedValue({
    notificationId: 'one',
    readAt: 'now',
  });
  vi.mocked(readAllNotifications).mockResolvedValue({ readAt: 'now' });
});
afterEach(cleanup);
describe('Notification query and socket synchronization', () => {
  it('fetches count at login but loads history only when the dropdown is opened', async () => {
    const { wrapper } = setup();
    const { result, rerender } = renderHook(
      ({ open }) => {
        useNotificationSocket();
        return useNotifications(open);
      },
      { wrapper, initialProps: { open: false } },
    );
    await waitFor(() =>
      expect(getNotificationUnreadCount).toHaveBeenCalledOnce(),
    );
    expect(getNotifications).not.toHaveBeenCalled();
    rerender({ open: true });
    await waitFor(() =>
      expect(result.current.data?.pages[0].items).toEqual([item]),
    );
  });
  it('recovers an event received while the initial history request is pending', async () => {
    let finish!: (value: NotificationPage) => void;
    vi.mocked(getNotifications).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { wrapper, socket, listeners } = setup();
    const { result } = renderHook(
      () => ({ attach: useNotificationSocket(), list: useNotifications(true) }),
      { wrapper },
    );
    let detach!: () => void;
    act(() => {
      detach = result.current.attach(socket);
      listeners.get('notificationCreated')?.();
    });
    await act(async () => {
      finish({ items: [], hasMore: false, nextCursor: null });
    });
    await waitFor(() =>
      expect(result.current.list.data?.pages[0].items).toEqual([item]),
    );
    expect(getNotifications).toHaveBeenCalledTimes(2);
    detach();
  });
  it('duplicate events and reconnects use authoritative counts and clean up listeners', async () => {
    const { wrapper, socket, listeners, client } = setup();
    const { result } = renderHook(
      () => ({ attach: useNotificationSocket(), list: useNotifications(true) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    let detach!: () => void;
    act(() => {
      detach = result.current.attach(socket);
      listeners.get('notificationCreated')?.();
      listeners.get('notificationCreated')?.();
      listeners.get('connect')?.();
    });
    await waitFor(() =>
      expect(
        vi.mocked(getNotificationUnreadCount).mock.calls.length,
      ).toBeGreaterThan(1),
    );
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(client.getQueryData(notificationKeys.count)).toEqual({
      unreadCount: 1,
    });
    expect(result.current.list.data?.pages[0].items).toHaveLength(1);
    detach();
    expect(listeners.size).toBe(0);
  });
  it('loads older pages using the server cursor', async () => {
    vi.mocked(getNotifications)
      .mockResolvedValueOnce({ ...page, hasMore: true, nextCursor: 'one' })
      .mockResolvedValueOnce({ ...page, items: [{ ...item, id: 'two' }] });
    const { wrapper } = setup();
    const { result } = renderHook(() => useNotifications(true), { wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(getNotifications).toHaveBeenLastCalledWith('one');
    await waitFor(() =>
      expect(
        result.current.data?.pages.flatMap((p) => p.items).map((n) => n.id),
      ).toEqual(['one', 'two']),
    );
  });
  it('failed read actions do not falsely clear the cached unread count', async () => {
    vi.mocked(readNotification).mockRejectedValue(new Error('offline'));
    const { wrapper, client } = setup();
    client.setQueryData(notificationKeys.count, { unreadCount: 1 });
    const { result } = renderHook(() => useNotificationActions(), { wrapper });
    await act(async () => {
      await expect(result.current.read.mutateAsync('one')).rejects.toThrow(
        'offline',
      );
    });
    expect(client.getQueryData(notificationKeys.count)).toEqual({
      unreadCount: 1,
    });
  });
  it('read-all refetches rather than clearing notifications created concurrently', async () => {
    const { wrapper, client } = setup();
    const { result } = renderHook(
      () => {
        useNotificationSocket();
        return useNotificationActions();
      },
      { wrapper },
    );
    await waitFor(() => expect(getNotificationUnreadCount).toHaveBeenCalled());
    await act(async () => {
      await result.current.readAll.mutateAsync();
    });
    expect(client.getQueryData(notificationKeys.count)).toEqual({
      unreadCount: 1,
    });
  });
  it('read events from another tab refresh the list and count', async () => {
    const { wrapper, socket, listeners, client } = setup();
    const { result } = renderHook(
      () => ({ attach: useNotificationSocket(), list: useNotifications(true) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    vi.mocked(getNotifications).mockResolvedValue({
      ...page,
      items: [{ ...item, readAt: 'now' }],
    });
    vi.mocked(getNotificationUnreadCount).mockResolvedValue({ unreadCount: 0 });
    let detach!: () => void;
    act(() => {
      detach = result.current.attach(socket);
      listeners.get('notificationRead')?.();
    });
    await waitFor(() =>
      expect(client.getQueryData(notificationKeys.count)).toEqual({
        unreadCount: 0,
      }),
    );
    await waitFor(() =>
      expect(result.current.list.data?.pages[0].items[0].readAt).toBe('now'),
    );
    expect(getNotifications).toHaveBeenCalledTimes(2);
    expect(getNotificationUnreadCount).toHaveBeenCalledTimes(2);
    detach();
  });
});
