import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import {
  QueryClient,
  QueryClientProvider,
  type InfiniteData,
} from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMessagingConnection } from '@/features/chat/hooks/use-messaging-connection';
import { chatQueryKeys } from '@/features/chat/hooks/query-keys';
import type {
  Message,
  PaginatedMessages,
} from '@/features/chat/types/chat.types';
import { AUTH_TOKEN_STORAGE_KEY } from '@/config/constants';
import { AUTH_TOKEN_REFRESHED_EVENT } from '@/api/client';
const mock = vi.hoisted(() => {
  const listeners = new Map<string, (...args: unknown[]) => void>();
  const socket = {
    connected: true,
    on: vi.fn((event: string, cb: (...args: unknown[]) => void) =>
      listeners.set(event, cb),
    ),
    off: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    connect: vi.fn(),
    removeAllListeners: vi.fn(() => listeners.clear()),
  };
  return { listeners, socket, io: vi.fn(() => socket) };
});
vi.mock('socket.io-client', () => ({ io: mock.io }));
vi.mock('@/api/client', () => ({
  AUTH_TOKEN_REFRESHED_EVENT: 'refresh',
  AUTH_SESSION_EXPIRED_EVENT: 'expired',
  refreshAccessToken: vi.fn(),
}));
vi.mock('@/config/env', () => ({ env: { wsBaseUrl: 'http://localhost' } }));
const message = {
  id: 'm1',
  conversationId: 'chat',
  senderId: 'other',
  content: 'Hello',
  createdAt: '2026-11-29T12:00:00Z',
} as Message;
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return {
    client,
    invalidate,
    ...renderHook(() => useMessagingConnection({ userId: 'me' }), { wrapper }),
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  mock.listeners.clear();
  mock.socket.disconnect.mockReturnValue(mock.socket);
  mock.socket.connect.mockReturnValue(mock.socket);
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    clear: () => storage.clear(),
  });
  localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, 'token');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const receive = (event: string, payload?: unknown) =>
  act(() => {
    mock.listeners.get(event)?.(payload);
  });
describe('App-wide messaging connection', () => {
  it('receives updates without an active chat and resyncs unread counts', () => {
    const { invalidate } = setup();
    receive('messageCreated', message);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: chatQueryKeys.unreadCount(),
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: chatQueryKeys.conversations(),
    });
    expect(mock.socket.emit).not.toHaveBeenCalled();
  });
  it('updates a known conversation preview for my own message without refetching unread data', () => {
    const { client, invalidate } = setup();
    client.setQueryData(chatQueryKeys.conversations(), [
      { id: 'chat', unreadCount: 0 },
    ]);
    const own = { ...message, senderId: 'me' };
    receive('messageCreated', own);
    expect(client.getQueryData(chatQueryKeys.conversations())).toEqual([
      expect.objectContaining({ lastMessage: own, unreadCount: 0 }),
    ]);
    for (const queryKey of [
      chatQueryKeys.unreadCount(),
      chatQueryKeys.conversations(),
    ]) {
      expect(invalidate).not.toHaveBeenCalledWith({ queryKey });
    }
  });
  it('does not request an unread increment for a message already visible in the active chat', () => {
    const { client, result, invalidate } = setup();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    client.setQueryData(chatQueryKeys.messages('chat'), {
      pages: [{ items: [], nextCursor: null, hasMore: false }],
      pageParams: [undefined],
    });
    act(() => result.current.setActiveConversation('chat'));
    receive('messageCreated', message);
    expect(result.current.visibleIncomingMessageId).toBe(message.id);
    expect(invalidate).not.toHaveBeenCalledWith({
      queryKey: chatQueryKeys.unreadCount(),
    });
  });

  it('deduplicates message events in loaded history', () => {
    const { client } = setup();
    client.setQueryData(chatQueryKeys.messages('chat'), {
      pages: [{ items: [], nextCursor: null, hasMore: false }],
      pageParams: [undefined],
    });
    receive('messageCreated', message);
    receive('messageCreated', message);
    const data = client.getQueryData<InfiniteData<PaginatedMessages>>(
      chatQueryKeys.messages('chat'),
    );
    expect(data?.pages[0].items).toHaveLength(1);
  });
  it('refetches counts and history after reconnect and private read events', () => {
    const { result, invalidate } = setup();
    act(() => result.current.setActiveConversation('chat'));
    receive('connect');
    receive('disconnect');
    receive('connect');
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: chatQueryKeys.messages('chat'),
    });
    invalidate.mockClear();
    receive('conversationRead', {
      conversationId: 'chat',
      readAt: 'older-than-newest-message',
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: chatQueryKeys.unreadCount(),
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: chatQueryKeys.conversations(),
    });
  });
  it('refreshes an established connection with new credentials and cleans up on logout', () => {
    const { unmount } = setup();
    act(() => window.dispatchEvent(new Event(AUTH_TOKEN_REFRESHED_EVENT)));
    expect(mock.socket.disconnect).toHaveBeenCalled();
    expect(mock.socket.connect).toHaveBeenCalled();
    unmount();
    expect(mock.socket.removeAllListeners).toHaveBeenCalled();
    expect(mock.listeners.size).toBe(0);
  });
  it('uses one connection across active conversation changes and unwraps the send acknowledgement', async () => {
    const { result } = setup();
    act(() => {
      result.current.setActiveConversation('a');
      result.current.setActiveConversation('b');
    });
    mock.socket.emit.mockImplementation((_event, _payload, ack) =>
      ack({ success: true, data: message }),
    );
    await expect(result.current.sendMessage('chat', 'Hello')).resolves.toEqual(
      message,
    );
    expect(mock.io).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mock.socket.off).toHaveBeenCalled());
  });
});
