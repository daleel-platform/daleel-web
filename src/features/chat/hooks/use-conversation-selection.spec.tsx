import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useConversationSelection } from '@/features/chat/hooks/use-conversation-selection';
import type { Conversation } from '@/features/chat/types/chat.types';
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>{children}</MemoryRouter>
);
afterEach(cleanup);
describe('Conversation selection', () => {
  it('keeps the selected chat when an incoming message reorders the list', async () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 1024,
    });
    const a = { id: 'a' } as Conversation;
    const b = { id: 'b' } as Conversation;
    const { result, rerender } = renderHook(
      ({ list }) => useConversationSelection(list),
      { wrapper, initialProps: { list: [a, b] } },
    );
    await waitFor(() =>
      expect(result.current.selectedConversationId).toBe('a'),
    );
    rerender({ list: [b, a] });
    expect(result.current.selectedConversationId).toBe('a');
  });
  it('does not select or read a chat automatically on the mobile conversation list', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 375,
    });
    const { result } = renderHook(
      () => useConversationSelection([{ id: 'a' } as Conversation]),
      { wrapper },
    );
    expect(result.current.selectedConversationId).toBeNull();
  });
});
