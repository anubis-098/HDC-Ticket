import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from './api';
import {
  IncomingMessageTracker,
  type IncomingMessage,
} from '@/features/chat/incoming-messages';
import { playChatSound, useChatSound } from '@/features/chat/sound';

export function useChatNotifications(userId?: string) {
  const client = useQueryClient();
  useChatSound();
  const tracker = useRef({ userId, messages: new IncomingMessageTracker() });
  const summary = useQuery({
    queryKey: ['it', 'notifications', userId],
    queryFn: () =>
      request<{ unreadCount: number; recent: IncomingMessage[] }>(
        '/chat/notifications',
      ),
    enabled: Boolean(userId),
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
    retry: false,
  });
  useEffect(() => {
    if (!summary.data || !userId) return;
    if (tracker.current.userId !== userId)
      tracker.current = { userId, messages: new IncomingMessageTracker() };
    if (tracker.current.messages.update(summary.data.recent)) playChatSound();
  }, [summary.data, userId]);
  useEffect(() => {
    if (!userId || typeof EventSource === 'undefined') return;
    const stream = new EventSource('/api/v1/it/chat/events?notifications=1');
    const refresh = () => {
      void client.invalidateQueries({
        queryKey: ['it', 'notifications', userId],
      });
      void client.invalidateQueries({ queryKey: ['it', 'tickets'] });
    };
    stream.addEventListener('notification', refresh);
    stream.addEventListener('ready', refresh);
    return () => stream.close();
  }, [client, userId]);
  return { unreadCount: summary.data?.unreadCount ?? 0 };
}
