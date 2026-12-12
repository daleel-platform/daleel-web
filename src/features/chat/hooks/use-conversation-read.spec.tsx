import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useConversationRead } from '@/features/chat/hooks/use-conversation-read';
import { markConversationRead } from '@/features/chat/api/chat.api';
vi.mock('@/features/chat/api/chat.api', () => ({
  markConversationRead: vi.fn(),
}));
const mark = vi.mocked(markConversationRead);
function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {children}
    </QueryClientProvider>
  );
}
function incoming(id: string) {
  return { id, senderId: 'other', isDeleted: false };
}
function visibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}
beforeEach(() => {
  mark.mockReset();
  mark.mockResolvedValue({ conversationId: 'chat', readAt: 'now' });
  visibility('visible');
});
afterEach(cleanup);
describe('Visible conversation read state', () => {
  it('skips already-read history and own messages, but marks a visible incoming event', async () => {
    const { rerender } = renderHook(
      ({ messages, eventId }) =>
        useConversationRead('chat', messages, 'me', 0, eventId, true),
      {
        wrapper,
        initialProps: {
          messages: [incoming('old')],
          eventId: undefined as string | undefined,
        },
      },
    );
    const own = { ...incoming('mine'), senderId: 'me' };
    rerender({ messages: [own], eventId: undefined });
    expect(mark).not.toHaveBeenCalled();
    rerender({ messages: [own, incoming('new')], eventId: 'new' });
    await waitFor(() =>
      expect(mark).toHaveBeenCalledExactlyOnceWith('chat', 'new'),
    );
  });

  it('retries a failed read after reconnect with the same displayed message', async () => {
    mark.mockRejectedValueOnce(new Error('offline'));
    const { rerender } = renderHook(
      ({ connected }) =>
        useConversationRead(
          'chat',
          [incoming('message-1')],
          'me',
          1,
          undefined,
          connected,
        ),
      { wrapper, initialProps: { connected: false } },
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(mark).toHaveBeenCalledTimes(1);
    rerender({ connected: true });
    await waitFor(() => expect(mark).toHaveBeenCalledTimes(2));
    expect(mark).toHaveBeenLastCalledWith('chat', 'message-1');
    await act(async () => {
      await Promise.resolve();
    });
    rerender({ connected: false });
    rerender({ connected: true });
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('keeps a failed read pending when reconnect happens in a hidden tab', async () => {
    mark.mockRejectedValueOnce(new Error('offline'));
    const { rerender } = renderHook(
      ({ connected }) =>
        useConversationRead(
          'chat',
          [incoming('message-1')],
          'me',
          1,
          undefined,
          connected,
        ),
      { wrapper, initialProps: { connected: false } },
    );
    await act(async () => {
      await Promise.resolve();
    });
    act(() => visibility('hidden'));
    rerender({ connected: true });
    expect(mark).toHaveBeenCalledTimes(1);
    act(() => visibility('visible'));
    await waitFor(() => expect(mark).toHaveBeenCalledTimes(2));
  });

  it('does not mark messages in a hidden tab; marks the displayed boundary when visible', async () => {
    visibility('hidden');
    renderHook(
      () =>
        useConversationRead(
          'chat',
          [incoming('message-1')],
          'me',
          1,
          undefined,
          true,
        ),
      {
        wrapper,
      },
    );
    expect(mark).not.toHaveBeenCalled();
    act(() => visibility('visible'));
    await waitFor(() =>
      expect(mark).toHaveBeenCalledExactlyOnceWith('chat', 'message-1'),
    );
  });
  it('does not mark unloaded history and marks newly displayed messages', async () => {
    const { rerender } = renderHook(
      ({ id }: { id: string | undefined }) =>
        useConversationRead(
          'chat',
          id ? [incoming(id)] : [],
          'me',
          1,
          undefined,
          true,
        ),
      { wrapper, initialProps: { id: undefined as string | undefined } },
    );
    expect(mark).not.toHaveBeenCalled();
    rerender({ id: 'message-1' });
    await waitFor(() => expect(mark).toHaveBeenCalledWith('chat', 'message-1'));
    rerender({ id: 'message-2' });
    await waitFor(() => expect(mark).toHaveBeenCalledWith('chat', 'message-2'));
  });
  it('does not leave a visibility listener after leaving the chat', () => {
    visibility('hidden');
    const { unmount } = renderHook(
      () =>
        useConversationRead(
          'chat',
          [incoming('message-1')],
          'me',
          1,
          undefined,
          true,
        ),
      { wrapper },
    );
    unmount();
    act(() => visibility('visible'));
    expect(mark).not.toHaveBeenCalled();
  });
  it('retries a failed read on focus without clearing its marker prematurely', async () => {
    mark.mockRejectedValueOnce(new Error('offline'));
    renderHook(
      () =>
        useConversationRead(
          'chat',
          [incoming('message-1')],
          'me',
          1,
          undefined,
          true,
        ),
      {
        wrapper,
      },
    );
    await act(async () => {
      await Promise.resolve();
    });
    act(() => window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(mark).toHaveBeenCalledTimes(2));
  });
});
