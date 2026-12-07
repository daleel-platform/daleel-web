export const chatQueryKeys = {
  all: ['chat'] as const,
  unreadCount: () => [...chatQueryKeys.all, 'unread-count'] as const,
  conversations: () => [...chatQueryKeys.all, 'conversations'] as const,
  messages: (conversationId: string) =>
    [...chatQueryKeys.all, 'messages', conversationId] as const,
};
