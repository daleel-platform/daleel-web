import { createContext } from 'react';
import type { MessagingConnection } from '@/features/chat/hooks/use-messaging-connection';

export const MessagingContext = createContext<MessagingConnection | null>(null);
