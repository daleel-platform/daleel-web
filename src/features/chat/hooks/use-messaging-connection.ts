import { useEffect, useRef, useState, useCallback } from 'react';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import {
  AUTH_SESSION_EXPIRED_EVENT,
  AUTH_TOKEN_REFRESHED_EVENT,
  refreshAccessToken,
} from '@/api/client';
import { AUTH_TOKEN_STORAGE_KEY } from '@/config/constants';
import { env } from '@/config/env';
import { chatQueryKeys } from '@/features/chat/hooks/query-keys';
import type {
  Conversation,
  Message,
  MessageDeletedPayload,
  PaginatedMessages,
  SendMessagePayload,
} from '@/features/chat/types/chat.types';

const SEND_MESSAGE_TIMEOUT_MS = 10_000;

interface UseMessagingConnectionOptions {
  userId: string;
  onSocket?: (socket: Socket) => () => void;
}

export interface MessagingConnection {
  sendMessage: (conversationId: string, content: string) => Promise<Message>;
  isConnected: boolean;
  visibleIncomingMessageId?: string;
  setActiveConversation: (id: string | null) => void;
}

interface WsErrorPayload {
  status?: string;
  statusCode?: number;
  message?: unknown;
}

function extractWsErrorMessage(payload: WsErrorPayload): string {
  if (Array.isArray(payload.message)) {
    const messages = payload.message.filter(
      (item): item is string => typeof item === 'string',
    );
    if (messages.length > 0) {
      return messages.join(', ');
    }
  }
  if (typeof payload.message === 'string' && payload.message.trim()) {
    return payload.message;
  }
  return 'Failed to send message.';
}

export function useMessagingConnection({
  userId,
  onSocket,
}: UseMessagingConnectionOptions): MessagingConnection {
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [visibleIncomingMessageId, setVisibleIncomingMessageId] =
    useState<string>();
  const activeConversationIdRef = useRef<string | null>(null);
  const hasConnectedOnceRef = useRef(false);

  const setActiveConversation = useCallback((id: string | null) => {
    if (activeConversationIdRef.current !== id)
      setVisibleIncomingMessageId(undefined);
    activeConversationIdRef.current = id;
  }, []);

  useEffect(() => {
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
        : null;

    if (!token) {
      return;
    }

    const socket: Socket = io(env.wsBaseUrl, {
      auth: (cb) => {
        const latestToken =
          typeof window !== 'undefined'
            ? localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
            : null;
        cb({ token: latestToken });
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;
    const unsubscribe = onSocket?.(socket);
    let isDisposed = false;
    let hasRetriedAuth = false;
    let isRefreshingFromSocket = false;

    const handleTokenRefreshed = () => {
      if (!isDisposed && !isRefreshingFromSocket) {
        hasRetriedAuth = false;
        socket.disconnect().connect();
      }
    };

    window.addEventListener(AUTH_TOKEN_REFRESHED_EVENT, handleTokenRefreshed);

    socket.on('connect', () => {
      hasRetriedAuth = false;
      setIsConnected(true);

      void queryClient.invalidateQueries({
        queryKey: chatQueryKeys.unreadCount(),
      });
      if (hasConnectedOnceRef.current) {
        void queryClient.invalidateQueries({
          queryKey: chatQueryKeys.conversations(),
        });
        if (activeConversationIdRef.current) {
          void queryClient.invalidateQueries({
            queryKey: chatQueryKeys.messages(activeConversationIdRef.current),
          });
        }
      }
      hasConnectedOnceRef.current = true;
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('error', (err: WsErrorPayload) => {
      if (err?.statusCode !== 401 || hasRetriedAuth || isDisposed) {
        return;
      }

      hasRetriedAuth = true;
      isRefreshingFromSocket = true;
      void refreshAccessToken()
        .then((newToken) => {
          if (isDisposed) return;
          if (newToken) {
            socket.disconnect().connect();
          } else {
            window.dispatchEvent(new CustomEvent(AUTH_SESSION_EXPIRED_EVENT));
          }
        })
        .finally(() => {
          isRefreshingFromSocket = false;
        });
    });

    socket.on('messageCreated', (newMessage: Message) => {
      // 1. Update message history in cache only if already loaded
      let hasLoadedPages = false;
      queryClient.setQueryData<InfiniteData<PaginatedMessages>>(
        chatQueryKeys.messages(newMessage.conversationId),
        (oldData) => {
          if (!oldData || oldData.pages.length === 0) {
            return undefined;
          }
          hasLoadedPages = true;

          const alreadyExists = oldData.pages.some((page) =>
            page.items.some((item) => item.id === newMessage.id),
          );
          if (alreadyExists) {
            return oldData;
          }

          const [newestPage, ...olderPages] = oldData.pages;
          return {
            ...oldData,
            pages: [
              {
                ...newestPage,
                items: [...newestPage.items, newMessage].sort(
                  (a, b) =>
                    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
                    a.id.localeCompare(b.id),
                ),
              },
              ...olderPages,
            ],
          };
        },
      );

      if (!hasLoadedPages) {
        void queryClient.invalidateQueries({
          queryKey: chatQueryKeys.messages(newMessage.conversationId),
        });
      }

      const viewingMessage =
        hasLoadedPages &&
        activeConversationIdRef.current === newMessage.conversationId &&
        document.visibilityState === 'visible';
      const incoming = newMessage.senderId !== userId;
      if (incoming && viewingMessage)
        setVisibleIncomingMessageId(newMessage.id);
      if (incoming && !viewingMessage) {
        void queryClient.invalidateQueries({
          queryKey: chatQueryKeys.unreadCount(),
        });
        void queryClient.invalidateQueries({
          queryKey: chatQueryKeys.conversations(),
        });
      }

      // 2. Update conversation list preview & order in cache
      let foundConversation = false;
      queryClient.setQueryData<Conversation[]>(
        chatQueryKeys.conversations(),
        (oldConversations) => {
          if (!oldConversations) return oldConversations;

          const updated = oldConversations.map((conv) => {
            if (conv.id === newMessage.conversationId) {
              foundConversation = true;
              if (
                conv.lastMessageAt &&
                Date.parse(conv.lastMessageAt) >
                  Date.parse(newMessage.createdAt)
              )
                return conv;
              return {
                ...conv,
                lastMessage: newMessage,
                lastMessageAt: newMessage.createdAt,
              };
            }
            return conv;
          });

          if (!foundConversation) {
            return oldConversations;
          }

          // Move the conversation with the new message to the top
          return [...updated].sort((a, b) => {
            const timeA = a.lastMessageAt
              ? new Date(a.lastMessageAt).getTime()
              : 0;
            const timeB = b.lastMessageAt
              ? new Date(b.lastMessageAt).getTime()
              : 0;
            return timeB - timeA;
          });
        },
      );

      if (!foundConversation) {
        void queryClient.invalidateQueries({
          queryKey: chatQueryKeys.conversations(),
        });
      }
    });

    socket.on('messageUpdated', (updatedMessage: Message) => {
      void queryClient.invalidateQueries({
        queryKey: chatQueryKeys.messages(updatedMessage.conversationId),
      });
      queryClient.setQueryData<InfiniteData<PaginatedMessages>>(
        chatQueryKeys.messages(updatedMessage.conversationId),
        (oldData) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === updatedMessage.id ? updatedMessage : item,
              ),
            })),
          };
        },
      );

      queryClient.setQueryData<Conversation[]>(
        chatQueryKeys.conversations(),
        (oldConversations) => {
          if (!oldConversations) return oldConversations;
          return oldConversations.map((conv) =>
            conv.lastMessage?.id === updatedMessage.id
              ? { ...conv, lastMessage: updatedMessage }
              : conv,
          );
        },
      );
    });

    socket.on('messageDeleted', (payload: MessageDeletedPayload) => {
      void queryClient.invalidateQueries({
        queryKey: chatQueryKeys.unreadCount(),
      });
      void queryClient.invalidateQueries({
        queryKey: chatQueryKeys.conversations(),
      });
      void queryClient.invalidateQueries({
        queryKey: chatQueryKeys.messages(payload.conversationId),
      });
      queryClient.setQueryData<InfiniteData<PaginatedMessages>>(
        chatQueryKeys.messages(payload.conversationId),
        (oldData) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === payload.messageId
                  ? {
                      ...item,
                      isDeleted: payload.isDeleted,
                      content: 'This message was deleted',
                    }
                  : item,
              ),
            })),
          };
        },
      );

      queryClient.setQueryData<Conversation[]>(
        chatQueryKeys.conversations(),
        (oldConversations) => {
          if (!oldConversations) return oldConversations;
          return oldConversations.map((conv) =>
            conv.lastMessage?.id === payload.messageId && conv.lastMessage
              ? {
                  ...conv,
                  lastMessage: {
                    ...conv.lastMessage,
                    isDeleted: payload.isDeleted,
                    content: 'This message was deleted',
                  },
                }
              : conv,
          );
        },
      );
    });

    socket.on('conversationRead', () => {
      // Refetch instead of clearing blindly: newer messages may have arrived after readAt.
      void queryClient.invalidateQueries({
        queryKey: chatQueryKeys.conversations(),
      });
      void queryClient.invalidateQueries({
        queryKey: chatQueryKeys.unreadCount(),
      });
    });

    return () => {
      isDisposed = true;
      unsubscribe?.();
      window.removeEventListener(
        AUTH_TOKEN_REFRESHED_EVENT,
        handleTokenRefreshed,
      );
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      hasConnectedOnceRef.current = false;
      setIsConnected(false);
    };
  }, [queryClient, userId, onSocket]);

  const sendMessage = useCallback(
    (conversationId: string, content: string): Promise<Message> => {
      return new Promise((resolve, reject) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          reject(new Error('Chat server is currently disconnected.'));
          return;
        }

        if (!conversationId) {
          reject(new Error('No active conversation selected.'));
          return;
        }

        let settled = false;

        const cleanup = () => {
          clearTimeout(timeoutId);
          socket.off('error', handleWsError);
        };

        const handleWsError = (err: WsErrorPayload) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(extractWsErrorMessage(err)));
        };

        const timeoutId = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error('Message send timed out. Please try again.'));
        }, SEND_MESSAGE_TIMEOUT_MS);

        socket.on('error', handleWsError);

        const payload: SendMessagePayload = {
          conversationId,
          content: content.trim(),
        };

        socket.emit(
          'sendMessage',
          payload,
          (
            response:
              Message | { success: true; data: Message } | { error: string },
          ) => {
            if (settled) return;
            settled = true;
            cleanup();
            if (
              response &&
              typeof response === 'object' &&
              'error' in response
            ) {
              reject(new Error(response.error));
            } else {
              resolve('data' in response ? response.data : response);
            }
          },
        );
      });
    },
    [],
  );

  return {
    sendMessage,
    isConnected,
    visibleIncomingMessageId,
    setActiveConversation,
  };
}
