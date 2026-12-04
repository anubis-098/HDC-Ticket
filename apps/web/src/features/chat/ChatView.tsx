import { Bell, BellOff, MessageCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { usePublicLanguage } from '@/app/public-language';
import { useChatSound } from './sound';
import './chat.css';

export function ChatSoundButton() {
  const { t } = usePublicLanguage();
  const sound = useChatSound();
  const enabled = sound.ready && !sound.muted;
  const label = enabled ? t('ปิดเสียงแจ้งเตือน', 'Mute notifications') : t('เปิดเสียงแจ้งเตือน', 'Enable notification sound');
  return (
    <button
      type="button"
      className="chat-sound-toggle"
      onClick={sound.toggle}
      aria-label={label}
      title={label}
      aria-pressed={enabled}
    >
      {enabled ? <Bell size={19} /> : <BellOff size={19} />}
    </button>
  );
}

export function ChatHeader({
  title,
  online,
  status,
}: {
  title: string;
  online: boolean;
  status: string;
}) {
  return (
    <header className="helpdesk-chat-header">
      <div className="helpdesk-chat-heading">
        <MessageCircle size={21} />
        <div>
          <strong>{title}</strong>
          <span className="helpdesk-chat-status">
            <i className={online ? 'online' : ''} />
            {status}
          </span>
        </div>
      </div>
      <ChatSoundButton />
    </header>
  );
}

export function ChatMessage({
  id,
  name,
  nameContent,
  role,
  createdAt,
  own,
  online,
  avatar,
  children,
  footer,
  mentioned,
}: {
  id: string;
  name: string;
  nameContent?: ReactNode;
  role?: string;
  createdAt: string;
  own: boolean;
  online?: boolean;
  avatar?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  mentioned?: boolean;
}) {
  const { t, locale } = usePublicLanguage();
  return (
    <article
      data-message-id={id}
      className={`helpdesk-message${own ? ' own' : ''}${mentioned ? ' mentioned' : ''}`}
    >
      <div className="helpdesk-chat-avatar">
        {avatar ?? <span>{name.slice(0, 1)}</span>}
        {online !== undefined && (
          <i
            className={online ? 'online' : ''}
            title={online ? t('ออนไลน์', 'Online') : t('ออฟไลน์', 'Offline')}
          />
        )}
      </div>
      <div className="helpdesk-message-content">
        <div className="helpdesk-message-meta">
          {nameContent ?? <strong>{name}</strong>}
          {role && <small>{role}</small>}
          <time dateTime={createdAt}>
            {new Date(createdAt).toLocaleString(locale, {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </time>
        </div>
        <div className="helpdesk-message-bubble">{children}</div>
        {footer}
      </div>
    </article>
  );
}
