import { usePublicLanguage } from '@/app/public-language';
import { Avatar } from '@/features/it/AccountProfile';
import { trackingAvatar } from './api';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Send, Paperclip, FileText, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImagePreview } from '@/components/ReportContent';
import { createRequestId } from '@/lib/request-id';
import { ChatHeader, ChatMessage } from '@/features/chat/ChatView';
import { NotificationToast, useNotificationToast } from '@/features/chat/NotificationToast';
import { playChatSound } from '@/features/chat/sound';
import { IncomingMessageTracker } from '@/features/chat/incoming-messages';
import { EmojiPicker } from '@/features/chat/EmojiPicker';
import { trackingFile, trackingRequest, uploadTrackingChatAttachment, type TrackingMessage } from './api';
import { userRequest } from './user-api';

export function TrackingChat({
  departmentId,
  ticketId,
  accountId,
}: {
  departmentId: string;
  ticketId: string;
  accountId?: string;
}) {
  const { t } = usePublicLanguage();
  const client = useQueryClient();
  const { toast, showToast } = useNotificationToast();
  const key = ['tracking-chat', departmentId, ticketId];
  const path = `${departmentId}/tickets/${ticketId}/messages`;
  const [live, setLive] = useState(false);
  const [clientId] = useState(createRequestId);
  const presence = useQuery({
    queryKey: ['tracking-presence', departmentId, ticketId, clientId],
    queryFn: () =>
      trackingRequest<{ staffOnline: number; guestsOnline: number }>(
        `${departmentId}/tickets/${ticketId}/presence`,
        {
          method: 'POST',
          body: JSON.stringify({
            clientId,
            active: document.visibilityState === 'visible',
          }),
        },
      ),
    refetchInterval: 25000,
    retry: false,
  });
  const chat = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      trackingRequest<{ messages: TrackingMessage[]; next: string | null }>(
        path + (pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''),
      ),
    getNextPageParam: (page) => page.next,
    refetchInterval: live ? 15_000 : 2_000,
    refetchIntervalInBackground: true,
  });
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const stream = new EventSource(`/api/v1/tracking/${departmentId}/tickets/${ticketId}/events`);
    const refresh = () =>
      void client.invalidateQueries({ queryKey: ['tracking-chat', departmentId, ticketId] });
    stream.addEventListener('ready', () => {
      setLive(true);
      refresh();
    });
    stream.addEventListener('chat', refresh);
    stream.onerror = () => setLive(false);
    return () => {
      stream.close();
      setLive(false);
    };
  }, [client, departmentId, ticketId]);
  const messages = useMemo(
    () =>
      [
        ...new Map(
          (chat.data?.pages.flatMap((page) => page.messages) ?? []).map((m) => [
            m.id,
            m,
          ]),
        ).values(),
      ].sort(
        (a, b) =>
          a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      ),
    [chat.data],
  );
  const notifications = useRef({
    ticketId,
    tracker: new IncomingMessageTracker(),
  });
  useEffect(() => {
    if (!chat.data) return;
    if (notifications.current.ticketId !== ticketId)
      notifications.current = {
        ticketId,
        tracker: new IncomingMessageTracker(),
      };
    if (notifications.current.tracker.update(messages.filter((m) => m.isStaff))) {
      playChatSound();
      showToast(t('เจ้าหน้าที่ IT ตอบข้อความแล้ว', "IT replied to your message."));
    }
  }, [chat.data, messages, ticketId, showToast, t]);
  const [ownIds, setOwnIds] = useState<Set<string>>(() => {
    try {
      return new Set(
        JSON.parse(
          sessionStorage.getItem('tracking-own-messages') ?? '[]',
        ) as string[],
      );
    } catch {
      return new Set();
    }
  });
  const [name, setName] = useState(() => {
    try {
      return sessionStorage.getItem('tracking-sender') ?? '';
    } catch {
      return '';
    }
  });
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<{ id: string; fileName: string; mime: string; size: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ payload: string; id: string; accountId?: string } | null>(null);
  const sending = useRef(false);
  const feed = useRef<HTMLDivElement>(null);
  const bottom = useRef(true);
  const latestId = messages.at(-1)?.id;
  useEffect(() => {
    if (bottom.current && feed.current)
      feed.current.scrollTop = feed.current.scrollHeight;
  }, [latestId]);

  const canSend = Boolean((accountId || name.trim()) && (draft.trim() || attachment));

  async function send() {
    if (sending.current || !canSend) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const message = {
        senderName: accountId ? undefined : name.trim(),
        message: draft.trim(),
        attachmentId: attachment?.id,
      };
      const payload = JSON.stringify(message);
      if (attempt.current?.payload !== payload || attempt.current.accountId !== accountId)
        attempt.current = { payload, id: createRequestId(), accountId };
      const request = {
        method: 'POST',
        body: JSON.stringify({ ...message, requestId: attempt.current.id }),
      };
      const result = accountId
        ? await userRequest<{ id: string }>(`/tracking/${path}`, request)
        : await trackingRequest<{ id: string }>(path, request);
      const nextIds = new Set([...ownIds, result.id].slice(-500));
      setOwnIds(nextIds);
      try {
        if (!accountId) sessionStorage.setItem('tracking-sender', name.trim());
        sessionStorage.setItem(
          'tracking-own-messages',
          JSON.stringify([...nextIds]),
        );
      } catch {
        /* optional convenience */
      }
      setDraft('');
      setAttachment(null);
      attempt.current = null;
      bottom.current = true;
      await client.invalidateQueries({ queryKey: key });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t('ส่งไม่สำเร็จ ลองส่งอีกครั้งได้โดยไม่สร้างข้อความซ้ำ', "Could not send. You can retry without creating a duplicate message."),
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function attach(file?: File) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      setAttachment(await uploadTrackingChatAttachment(departmentId, ticketId, file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('แนบไฟล์ไม่สำเร็จ', "Could not attach the file."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="helpdesk-chat tracking-chat" aria-label={t("แชทกับ IT", "Chat with IT")}>
      <NotificationToast toast={toast} />
      <ChatHeader
        title={t("แชทประจำงาน", "Ticket chat")}
        online={!presence.isError && (presence.data?.staffOnline ?? 0) > 0}
        status={
          presence.isPending
            ? t('กำลังตรวจสอบสถานะ…', "Checking availability…")
            : presence.isError
              ? t('ตรวจสอบสถานะออนไลน์ไม่ได้', "Could not check availability")
              : presence.data?.staffOnline
                ? t(`ทีม IT ออนไลน์ ${presence.data.staffOnline} คน`, `IT staff online: ${presence.data.staffOnline}`)
                : t('ทีม IT ออฟไลน์ · ฝากข้อความไว้ได้', "IT is offline. You can leave a message.")
        }
      />
      <div
        className="helpdesk-chat-feed"
        ref={feed}
        onScroll={() => {
          const el = feed.current;
          if (el)
            bottom.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 90;
        }}
      >
        {chat.hasNextPage && (
          <button
            type="button"
            className="tracking-older"
            disabled={chat.isFetchingNextPage}
            onClick={async () => {
              const height = feed.current?.scrollHeight ?? 0;
              bottom.current = false;
              await chat.fetchNextPage();
              requestAnimationFrame(() => {
                if (feed.current)
                  feed.current.scrollTop += feed.current.scrollHeight - height;
              });
            }}
          >
            {chat.isFetchingNextPage ? t('กำลังโหลด…', "Loading…") : t('ดูข้อความก่อนหน้า', "Load earlier messages")}
          </button>
        )}
        {chat.isPending && (
          <p className="helpdesk-chat-empty">{t("กำลังโหลดข้อความ…", "Loading messages…")}</p>
        )}
        {chat.isError && (
          <p role="alert">
            {t("โหลดแชทไม่สำเร็จ", "Could not load chat.")}{' '}
            <button type="button" onClick={() => void chat.refetch()}>
              {t("ลองอีกครั้ง", "Try again")}
            </button>
          </p>
        )}
        {!chat.isPending && !chat.isError && !messages.length && (
          <p className="helpdesk-chat-empty">{t("เริ่มบทสนทนาได้ที่นี่", "Start a conversation here")}</p>
        )}
        {messages.map((m) => {
          const profile = m.isStaff ? m.staff : m.sender;
          const profilePath = `/api/v1/tracking/${departmentId}/tickets/${ticketId}/senders/${profile?.id}`;
          return (
          <ChatMessage
            key={m.id}
            id={m.id}
            name={m.senderName}
            nameContent={
              profile ? (
                <Avatar
                  user={{ ...profile, username: '' }}
                  nameOnly
                  avatarUrl={
                    profile.avatarId
                      ? m.isStaff ? trackingAvatar(departmentId, profile.id) : `${profilePath}/avatar`
                      : undefined
                  }
                  coverUrl={profile.coverId ? m.isStaff ? trackingAvatar(departmentId, profile.id, 'cover') : `${profilePath}/cover` : undefined}
                />
              ) : undefined
            }
            role={m.isStaff ? 'IT' : t('ผู้ใช้แผนก', "Department user")}
            createdAt={m.createdAt}
            own={ownIds.has(m.id)}
            online={m.presence ? m.presence === 'ONLINE' : undefined}
          >
            {m.image &&
              (m.image.mime.startsWith('image/') ? (
                <ImagePreview
                  src={trackingFile(departmentId, ticketId, m.image.id, m.isStaff ? 'chat' : 'report')}
                  alt={m.image.fileName ?? t('รูปจาก IT', "Image from IT")}
                />
              ) : (
                <a
                  href={trackingFile(
                    departmentId,
                    ticketId,
                    m.image.id,
                    m.isStaff ? 'chat' : 'report',
                  )}
                  download
                >
                  <Paperclip size={15} />
                  {m.image.fileName ?? t('ไฟล์แนบ', "Attachment")}
                </a>
              ))}
            {m.message && <p>{m.message}</p>}
          </ChatMessage>
          );
        })}
      </div>
      <form
        className="helpdesk-chat-compose"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {!accountId && <label className="helpdesk-chat-sender" htmlFor="tracking-name">
          {t("ชื่อผู้ส่ง", "Sender name")}
          <input
            id="tracking-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            required
            disabled={busy}
            placeholder={t("ชื่อที่ให้ IT ติดต่อกลับ", "Name IT can contact")}
            autoComplete="name"
          />
        </label>}
        <div className="chat-input-group">
          {attachment && (
            <div className="chat-attachment">
              {attachment.mime.startsWith('image/') ? <img src={trackingFile(departmentId, ticketId, attachment.id)} alt={t("รูปที่จะส่ง", "Image to send")} /> : <FileText size={20} />}
              <span>{attachment.fileName}</span>
              <button type="button" aria-label={t("นำไฟล์แนบออก", "Remove attachment")} onClick={() => setAttachment(null)}><X size={16} /></button>
            </div>
          )}
          <textarea
            aria-label={t("ข้อความถึง IT", "Message to IT")}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={1000}
            disabled={busy}
            placeholder={t("พิมพ์ข้อความถึงทีม IT…", "Type a message to IT…")}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <div className="chat-compose-actions">
            <label className="chat-upload" title={t("แนบรูปหรือไฟล์ไม่เกิน 20 MB", "Attach an image or file up to 20 MB")}>
              <Paperclip size={18} />
              <input aria-label={t("แนบรูปหรือไฟล์ไม่เกิน 20 MB", "Attach an image or file up to 20 MB")} type="file" disabled={busy} onChange={(event) => { void attach(event.target.files?.[0]); event.target.value = ''; }} />
            </label>
            <EmojiPicker disabled={busy} onPick={(emoji) => setDraft((value) => `${value}${emoji}`)} />
            <small>{draft.length} {t("/ 1,000 · ไฟล์ ≤ 20 MB", "/ 1,000 · Files ≤ 20 MB")}</small>
            <Button
              type="submit"
              disabled={busy || !canSend}
              aria-label={t("ส่งข้อความ", "Send message")}
            >
              <Send size={16} />
              {busy ? t('กำลังส่ง…', "Sending…") : t('ส่งข้อความ', "Send message")}
            </Button>
          </div>
        </div>
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
