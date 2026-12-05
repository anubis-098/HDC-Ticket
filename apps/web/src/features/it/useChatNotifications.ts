import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from './api';
import {
  IncomingMessageTracker,
  type IncomingMessage,
} from '@/features/chat/incoming-messages';
import { playChatSound, useChatSound } from '@/features/chat/sound';
import { readSound } from '@/features/chat/sound-preferences';
import { newTicketAlertDuration, newTicketAlertExitDuration, type NewTicketNotice } from './NewTicketAlert';

export function useChatNotifications(userId: string | undefined, showToast: (text: string) => void) {
  const client = useQueryClient();
  useChatSound();
  const [ticketAlert, setTicketAlert] = useState<NewTicketNotice>();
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
        recentTickets?: NewTicketNotice['ticket'][];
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
    const freshTickets = summary.data.recentTickets
      ? tracker.current.tickets.takeNew(summary.data.recentTickets)
      : [];
    const [ticket] = freshTickets;
    if (!newMessages && !ticket) return;
    if (ticket && (!newMessages || readSound('ticket') !== 'silent')) playChatSound('ticket');
    else playChatSound('chat');
    if (ticket) setTicketAlert((current) => ({
      userId, ticket, count: freshTickets.length + (current?.userId === userId && !current.closing ? current.count : 0),
    }));
    if (newMessages) showToast('มีข้อความแชทใหม่');
  }, [summary.data, userId, showToast]);
  useEffect(() => {
    if (!ticketAlert) return;
    const timer = window.setTimeout(() => {
      setTicketAlert((current) => current === ticketAlert
        ? ticketAlert.closing ? undefined : { ...ticketAlert, closing: true }
        : current);
    }, ticketAlert.closing ? newTicketAlertExitDuration : newTicketAlertDuration);
    return () => window.clearTimeout(timer);
  }, [ticketAlert]);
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
    ticketAlert: ticketAlert?.userId === userId ? ticketAlert : undefined,
    acknowledgeTicketAlert: () => setTicketAlert((current) => current && !current.closing ? { ...current, closing: true } : current),
  };
}
