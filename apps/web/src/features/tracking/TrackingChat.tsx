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
import { playChatSound } from '@/features/chat/sound';
import { IncomingMessageTracker } from '@/features/chat/incoming-messages';
import { EmojiPicker } from '@/features/chat/EmojiPicker';
import { trackingFile, trackingRequest, uploadTrackingChatAttachment, type TrackingMessage } from './api';

export function TrackingChat({
  departmentId,
  ticketId,
}: {
  departmentId: string;
  ticketId: string;
}) {
  const client = useQueryClient();
  const key = ['tracking-chat', departmentId, ticketId];
  const path = `${departmentId}/tickets/${ticketId}/messages`;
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
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
  });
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
    if (notifications.current.tracker.update(messages.filter((m) => m.isStaff)))
      playChatSound();
  }, [chat.data, messages, ticketId]);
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
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const sending = useRef(false);
  const feed = useRef<HTMLDivElement>(null);
  const bottom = useRef(true);
  const latestId = messages.at(-1)?.id;
  useEffect(() => {
    if (bottom.current && feed.current)
      feed.current.scrollTop = feed.current.scrollHeight;
  }, [latestId]);

  async function send() {
    if (sending.current || !name.trim() || (!draft.trim() && !attachment)) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const payload = JSON.stringify({
        senderName: name.trim(),
        message: draft.trim(),
        attachmentId: attachment?.id,
      });
      if (attempt.current?.payload !== payload)
        attempt.current = { payload, id: createRequestId() };
      const result = await trackingRequest<{ id: string }>(path, {
        method: 'POST',
        body: JSON.stringify({
          ...JSON.parse(payload),
          requestId: attempt.current.id,
        }),
      });
      const nextIds = new Set([...ownIds, result.id].slice(-500));
      setOwnIds(nextIds);
      try {
        sessionStorage.setItem('tracking-sender', name.trim());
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
          : 'ส่งไม่สำเร็จ ลองส่งอีกครั้งได้โดยไม่สร้างข้อความซ้ำ',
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
      setError(cause instanceof Error ? cause.message : 'แนบไฟล์ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="helpdesk-chat tracking-chat" aria-label="แชทกับ IT">
      <ChatHeader
        title="แชทประจำงาน"
        online={!presence.isError && (presence.data?.staffOnline ?? 0) > 0}
        status={
          presence.isPending
            ? 'กำลังตรวจสอบสถานะ…'
            : presence.isError
              ? 'ตรวจสอบสถานะออนไลน์ไม่ได้'
              : presence.data?.staffOnline
                ? `ทีม IT ออนไลน์ ${presence.data.staffOnline} คน`
                : 'ทีม IT ออฟไลน์ · ฝากข้อความไว้ได้'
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
            {chat.isFetchingNextPage ? 'กำลังโหลด…' : 'ดูข้อความก่อนหน้า'}
          </button>
        )}
        {chat.isPending && (
          <p className="helpdesk-chat-empty">กำลังโหลดข้อความ…</p>
        )}
        {chat.isError && (
          <p role="alert">
            โหลดแชทไม่สำเร็จ{' '}
            <button type="button" onClick={() => void chat.refetch()}>
              ลองอีกครั้ง
            </button>
          </p>
        )}
        {!chat.isPending && !chat.isError && !messages.length && (
          <p className="helpdesk-chat-empty">เริ่มบทสนทนาได้ที่นี่</p>
        )}
        {messages.map((m) => (
          <ChatMessage
            key={m.id}
            id={m.id}
            name={m.senderName}
            nameContent={
              m.isStaff && m.staff ? (
                <Avatar
                  user={{ ...m.staff, username: '' }}
                  nameOnly
                  avatarUrl={
                    m.staff.avatarId
                      ? trackingAvatar(departmentId, m.staff.id)
                      : undefined
                  }
                />
              ) : undefined
            }
            role={m.isStaff ? 'IT' : 'ผู้ใช้แผนก'}
            createdAt={m.createdAt}
            own={ownIds.has(m.id)}
            online={m.presence ? m.presence === 'ONLINE' : undefined}
          >
            {m.image &&
              (m.image.mime.startsWith('image/') ? (
                <ImagePreview
                  src={trackingFile(departmentId, ticketId, m.image.id, m.isStaff ? 'chat' : 'report')}
                  alt={m.image.fileName ?? 'รูปจาก IT'}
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
                  {m.image.fileName ?? 'ไฟล์แนบ'}
                </a>
              ))}
            {m.message && <p>{m.message}</p>}
          </ChatMessage>
        ))}
      </div>
      <form
        className="helpdesk-chat-compose"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label className="helpdesk-chat-sender" htmlFor="tracking-name">
          ชื่อผู้ส่ง
          <input
            id="tracking-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            required
            disabled={busy}
            placeholder="ชื่อที่ให้ IT ติดต่อกลับ"
            autoComplete="name"
          />
        </label>
        <div className="chat-input-group">
          {attachment && (
            <div className="chat-attachment">
              {attachment.mime.startsWith('image/') ? <img src={trackingFile(departmentId, ticketId, attachment.id)} alt="รูปที่จะส่ง" /> : <FileText size={20} />}
              <span>{attachment.fileName}</span>
              <button type="button" aria-label="นำไฟล์แนบออก" onClick={() => setAttachment(null)}><X size={16} /></button>
            </div>
          )}
          <textarea
            aria-label="ข้อความถึง IT"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={1000}
            disabled={busy}
            placeholder="พิมพ์ข้อความถึงทีม IT…"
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
            <label className="chat-upload" title="แนบรูปหรือไฟล์ไม่เกิน 20 MB">
              <Paperclip size={18} />
              <input aria-label="แนบรูปหรือไฟล์ไม่เกิน 20 MB" type="file" disabled={busy} onChange={(event) => { void attach(event.target.files?.[0]); event.target.value = ''; }} />
            </label>
            <EmojiPicker disabled={busy} onPick={(emoji) => setDraft((value) => `${value}${emoji}`)} />
            <small>{draft.length} / 1,000 · ไฟล์ ≤ 20 MB</small>
            <Button
              type="submit"
              disabled={busy || !name.trim() || (!draft.trim() && !attachment)}
              aria-label="ส่งข้อความ"
            >
              <Send size={16} />
              {busy ? 'กำลังส่ง…' : 'ส่งข้อความ'}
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
