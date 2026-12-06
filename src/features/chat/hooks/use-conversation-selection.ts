import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import type { Conversation } from '@/features/chat/types/chat.types';

export function useConversationSelection(conversations: Conversation[]): {
  selectedConversationId: string | null;
  selectConversation: (id: string) => void;
  backToList: () => void;
} {
  const [params, setParams] = useSearchParams();
  const selectedConversationId = params.get('conversationId');
  const firstId = conversations[0]?.id;
  useEffect(() => {
    // Persist the initial desktop selection so incoming list reordering cannot switch chats.
    if (!selectedConversationId && firstId && window.innerWidth >= 768) {
      setParams({ conversationId: firstId }, { replace: true });
    }
  }, [selectedConversationId, firstId, setParams]);
  return {
    selectedConversationId,
    selectConversation: (id) => setParams({ conversationId: id }),
    backToList: () => setParams({}),
  };
}
