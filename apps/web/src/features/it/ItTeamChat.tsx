import { ChatHeader, ChatMessage } from '@/features/chat/ChatView';
import { ImagePreview } from '@/components/ReportContent';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Paperclip,
  Send,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmojiPicker } from '@/features/chat/EmojiPicker';
import { Avatar } from './AccountProfile';
import {
  chatEventsUrl,
  chatMessages,
  directory,
  imageUrl,
  me,
  request,
  sendChatMessage,
  uploadChatAttachment,
} from './api';

export default function ItTeamChat({ ticketId }: { ticketId?: string }) {
  const client = useQueryClient();
  const key = ['it', 'chat', ticketId ?? 'team'];
  const identity = useQuery({ queryKey: ['it-me'], queryFn: me });
  const members = useQuery({
    queryKey: ['it', 'directory'],
    queryFn: directory,
    refetchInterval: 15000,
  });
  const [live, setLive] = useState(false);
  const messages = useQuery({
    queryKey: key,
    queryFn: () => chatMessages(ticketId),
    refetchInterval: live ? 15_000 : 2_000,
  });
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<{
    id: string;
    mime: string;
    fileName: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const feed = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef(true);
  const read = useRef(new Set<string>());
  const ownId = identity.data?.user.id;
  const username = identity.data?.user.username;
  const candidates = (members.data ?? [])
    .filter(
      (u) =>
        mentionQuery !== null &&
        u.id !== ownId &&
        (ticketId || u.role !== 'DEPARTMENT') &&
        (u.username.toLowerCase().includes(mentionQuery.toLowerCase()) ||
          u.fullName.toLowerCase().includes(mentionQuery.toLowerCase())),
    )
    .slice(0, 7);

  useEffect(() => {
    if (!ownId || typeof EventSource === 'undefined') return;
    const stream = new EventSource(chatEventsUrl(ticketId));
    const refresh = () => {
      void client.invalidateQueries({
        queryKey: ['it', 'chat', ticketId ?? 'team'],
      });
    };
    stream.addEventListener('ready', () => {
      setLive(true);
      refresh();
    });
    stream.addEventListener('chat', refresh);
    stream.addEventListener(
      'presence',
      () => void client.invalidateQueries({ queryKey: ['it', 'directory'] }),
    );
    stream.onerror = () => setLive(false);
    return () => {
      stream.close();
      setLive(false);
    };
  }, [client, ownId, ticketId]);

  const latestId = messages.data?.messages.at(-1)?.id;
  useEffect(() => {
    if (bottom.current && feed.current)
      feed.current.scrollTo({
        top: feed.current.scrollHeight,
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')
          .matches
          ? 'instant'
          : 'smooth',
      });
  }, [latestId]);
  useEffect(() => {
    const mark = () => {
      if (
        document.visibilityState !== 'visible' ||
        !document.hasFocus() ||
        !feed.current
      )
        return;
      const rect = feed.current.getBoundingClientRect();
      const ids = Array.from(
        feed.current.querySelectorAll<HTMLElement>('[data-message-id]'),
      )
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.bottom > Math.max(rect.top, 0) &&
            r.top < Math.min(rect.bottom, window.innerHeight)
          );
        })
        .map((el) => el.dataset.messageId!)
        .filter((id) => !read.current.has(id));
      if (!ids.length) return;
      ids.forEach((id) => read.current.add(id));
      void request('/chat/read', {
        method: 'POST',
        body: JSON.stringify({ ticketId, ids }),
      }).then(() => {
        void client.invalidateQueries({ queryKey: ['it', 'notifications'] });
        if (ticketId) void client.invalidateQueries({ queryKey: ['it', 'tickets'] });
      }).catch(() => ids.forEach((id) => read.current.delete(id)));
    };
    const interval = window.setInterval(mark, 2000);
    mark();
    return () => window.clearInterval(interval);
  }, [messages.data, ticketId, client]);

  async function attach(file?: File) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      setAttachment(await uploadChatAttachment(file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy || (!draft.trim() && !attachment)) return;
    setBusy(true);
    setError('');
    try {
      await sendChatMessage(draft, ticketId, attachment?.id);
      setDraft('');
      setAttachment(null);
      setMentionQuery(null);
      bottom.current = true;
      await client.invalidateQueries({ queryKey: key });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function updateMention(value: string, caret: number) {
    const match = value.slice(0, caret).match(/(?:^|\s)@([a-z0-9._-]*)$/i);
    setMentionQuery(match ? match[1] : null);
    setMentionIndex(0);
  }
  function chooseMention(value: string) {
    const field = input.current;
    if (!field) return;
    const caret = field.selectionStart;
    const before = draft.slice(0, caret);
    if (!/(?:^|\s)@([a-z0-9._-]*)$/i.test(before)) return;
    const at = before.lastIndexOf('@');
    setDraft(`${draft.slice(0, at)}@${value} ${draft.slice(caret)}`);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(at + value.length + 2, at + value.length + 2);
    });
  }
  function messageText(value: string) {
    const known = new Set(
      (members.data ?? []).map((user) => user.username.toLowerCase()),
    );
    return value.split(/(@[a-z0-9._-]{3,50})/gi).map((part, index) =>
      part.startsWith('@') && known.has(part.slice(1).toLowerCase()) ? (
        <mark className="chat-mention" key={index}>
          {part}
        </mark>
      ) : (
        part
      ),
    );
  }
  return (
    <section className="team-chat helpdesk-chat">
      <ChatHeader title={ticketId ? 'แชทประจำงาน' : 'IT Team Chat'} online={ticketId ? Boolean(messages.data?.guestsOnline) : Boolean(members.data?.some((user) => user.id !== ownId && user.presence === 'ONLINE'))} status={ticketId ? ((messages.data?.guestsOnline ?? 0) > 0 ? 'ผู้ใช้แผนกออนไลน์ ' + messages.data!.guestsOnline + ' คน' : 'ยังไม่มีผู้ใช้แผนกออนไลน์') : (live ? 'เชื่อมต่อแชทแล้ว' : 'กำลังเชื่อมต่อแชท')} />
      <div
        className="helpdesk-chat-feed"
        ref={feed}
        onScroll={() => {
          const el = feed.current!;
          bottom.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {messages.isPending && <p className="it-empty">กำลังโหลดแชท…</p>}
        {messages.isError && (
          <p role="alert">
            โหลดแชทไม่ได้{' '}
            <button onClick={() => void messages.refetch()}>ลองใหม่</button>
          </p>
        )}
        {messages.data?.messages.length === 0 && (
          <p className="it-empty">เริ่มบทสนทนาได้ที่นี่</p>
        )}
        {messages.data?.messages.map((m) => (
          <ChatMessage key={m.id} id={m.id} name={m.user.fullName} role={m.isGuest ? 'ผู้ใช้แผนก' : undefined} createdAt={m.createdAt} own={!m.isGuest && m.user.id === ownId}
            nameContent={m.isGuest && m.hasProfile ? <Avatar user={m.user} nameOnly coverUrl={m.user.coverId ? imageUrl(m.user.coverId) : undefined} /> : undefined}
            online={m.isGuest ? undefined : (members.data?.find((u) => u.id === m.user.id) ?? m.user).presence === 'ONLINE'}
            mentioned={Boolean(username && m.message.toLowerCase().includes('@' + username.toLowerCase()))}
            avatar={m.isGuest ? undefined : <Avatar user={members.data?.find((u) => u.id === m.user.id) ?? m.user} />}
            footer={<small className="read-receipt" tabIndex={0} title={m.reads.map((r) => r.fullName).join(', ') || 'ยังไม่มีผู้อื่นอ่าน'}>{m.reads.length ? '✓ อ่านแล้ว ' + m.reads.length : 'ส่งแล้ว'}<span>{m.reads.map((r) => r.fullName).join(', ') || 'ยังไม่มีผู้อื่นอ่าน'}</span></small>}>
            {m.imageId && ((m.image?.mime.startsWith('image/') ?? true)
              ? <ImagePreview src={m.isGuest ? `/api/v1/it/ticket-attachments/${m.imageId}` : imageUrl(m.imageId)} alt={m.image?.fileName ?? 'รูปแนบในแชท'} />
              : <a className="chat-file-link" href={m.isGuest ? `/api/v1/it/ticket-attachments/${m.imageId}` : imageUrl(m.imageId)} download={m.image?.fileName ?? 'attachment'}><FileText size={18} /><span>{m.image?.fileName ?? 'ไฟล์แนบ'}</span></a>)}
            {m.message && <p>{messageText(m.message)}</p>}
          </ChatMessage>
        ))}
      </div>
      {identity.data?.user.role !== 'MANAGER' && <form className="team-chat-compose helpdesk-chat-compose" onSubmit={(e) => void send(e)}>
        <div className="chat-input-group">
          {attachment && (
            <div className="chat-attachment">
              {attachment.mime.startsWith('image/') ? (
                <img src={imageUrl(attachment.id)} alt="ไฟล์ที่จะส่ง" />
              ) : (
                <FileText size={20} />
              )}
              <span>{attachment.fileName}</span>
              <button
                type="button"
                aria-label="นำไฟล์แนบออก"
                onClick={() => setAttachment(null)}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <textarea
            ref={input}
            aria-label="ข้อความแชท"
            placeholder="พิมพ์ข้อความ หรือ @ เพื่อแท็กเพื่อนร่วมทีม…"
            maxLength={1000}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              updateMention(e.target.value, e.target.selectionStart);
            }}
            onClick={(e) =>
              updateMention(draft, e.currentTarget.selectionStart)
            }
            onKeyDown={(e) => {
              if (mentionQuery !== null && candidates.length) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setMentionIndex(
                    (index) =>
                      (index +
                        (e.key === 'ArrowDown' ? 1 : -1) +
                        candidates.length) %
                      candidates.length,
                  );
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  chooseMention(
                    candidates[mentionIndex]?.username ??
                      candidates[0].username,
                  );
                  return;
                }
                if (e.key === 'Escape') {
                  setMentionQuery(null);
                  return;
                }
              }
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send(e);
              }
            }}
          />
          {mentionQuery !== null && candidates.length > 0 && (
            <div
              className="chat-mention-list"
              role="listbox"
              aria-label="แท็ก Account"
            >
              {candidates.map((u, i) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={i === mentionIndex}
                  key={u.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => chooseMention(u.username)}
                >
                  <Avatar user={u} />
                  <span>
                    <strong>{u.fullName}</strong>
                    <small>@{u.username}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="chat-compose-actions">
            <label className="chat-upload" title="แนบไฟล์ไม่เกิน 20 MB">
              <Paperclip size={18} />
              <input
                aria-label="แนบไฟล์ไม่เกิน 20 MB"
                type="file"
                disabled={busy}
                onChange={(e) => {
                  void attach(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <EmojiPicker disabled={busy} onPick={(emoji) => setDraft((value) => `${value}${emoji}`)} />
            <small>
              {busy ? 'กำลังส่งข้อมูล…' : `${draft.length}/1000 · ไฟล์ ≤ 20 MB`}
            </small>
            <Button
              disabled={busy || (!draft.trim() && !attachment)}
              aria-label="ส่งข้อความ"
            >
              <Send size={16} />
            </Button>
          </div>
        </div>
        {error && (
          <p role="alert" className="it-form-error">
            {error}
          </p>
        )}
      </form>}
    </section>
  );
}
