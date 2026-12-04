import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from './api';
import {
  IncomingMessageTracker,
  type IncomingMessage,
} from '@/features/chat/incoming-messages';
import { playChatSound, useChatSound } from '@/features/chat/sound';
import { readSound } from '@/features/chat/sound-preferences';

export function useChatNotifications(userId: string | undefined, showToast: (text: string) => void) {
  const client = useQueryClient();
  useChatSound();
  const tracker = useRef({
    userId,
    messages: new IncomingMessageTracker(),
    tickets: new IncomingMessageTracker(),
  });
  const summary = useQuery({
    queryKey: ['it', 'notifications', userId],
    queryFn: () =>
      request<{
        unreadCount: number;
        newTaskCount?: number;
        recent: IncomingMessage[];
        recentTickets?: IncomingMessage[];
      }>(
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
      tracker.current = {
        userId,
        messages: new IncomingMessageTracker(),
        tickets: new IncomingMessageTracker(),
      };
    const newMessages = tracker.current.messages.update(summary.data.recent);
    const newTickets = summary.data.recentTickets
      ? tracker.current.tickets.update(summary.data.recentTickets)
      : false;
    if (!newMessages && !newTickets) return;
    if (newTickets && (!newMessages || readSound('ticket') !== 'silent')) playChatSound('ticket');
    else playChatSound('chat');
    showToast(newTickets && newMessages
      ? 'มี Ticket ใหม่และข้อความแชทใหม่'
      : newTickets ? 'มี Ticket ใหม่ในเมนู Task' : 'มีข้อความแชทใหม่');
  }, [summary.data, userId, showToast]);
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
  return {
    unreadCount: summary.data?.unreadCount ?? 0,
    newTaskCount: summary.data?.newTaskCount ?? 0,
  };
}
