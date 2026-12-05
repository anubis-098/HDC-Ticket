import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './profile-card.css';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { directory, imageUrl, profile } from './api';
import { type ItUser, roleLabel } from './types';

export function Avatar({
  user,
  nameOnly = false,
  avatarUrl,
  coverUrl,
}: {
  user: ItUser;
  nameOnly?: boolean;
  avatarUrl?: string;
  coverUrl?: string;
}) {
  const [hoverStyle, setHoverStyle] = useState<React.CSSProperties>({});
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const tooltipId = useId();
  const src =
    avatarUrl ?? (user.avatarId ? imageUrl(user.avatarId) : undefined);
  const presence = user.presence ?? 'OFFLINE';
  function cancelClose() {
    clearTimeout(closeTimer.current);
  }
  function show() {
    cancelClose();
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const half = Math.min(119, (window.innerWidth - 24) / 2);
    const center = Math.min(
      Math.max(rect.left + rect.width / 2, half + 12),
      window.innerWidth - half - 12,
    );
    const above = rect.top > 230;
    setHoverStyle({
      position: 'fixed',
      left: center,
      top: above
        ? rect.top - 8
        : Math.min(rect.bottom + 8, Math.max(12, window.innerHeight - 230)),
      bottom: 'auto',
      transform: above ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
    });
    setOpen(true);
  }
  function scheduleClose() {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  }
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !trigger.current?.contains(event.target) &&
        !card.current?.contains(event.target)
      )
        setOpen(false);
    };
    const reposition = () => setOpen(false);
    const scroll = (event: Event) => {
      if (
        !(event.target instanceof Node) ||
        !card.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener('keydown', dismiss);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('keydown', dismiss);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [open]);
  return (
    <span
      ref={trigger}
      className="account-avatar-trigger"
      tabIndex={nameOnly ? undefined : 0}
      aria-describedby={open ? tooltipId : undefined}
      onMouseEnter={show}
      onMouseLeave={scheduleClose}
      onFocus={show}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      {nameOnly ? (
        <button
          type="button"
          className="profile-name-trigger"
          onClick={show}
          aria-describedby={open ? tooltipId : undefined}
        >
          {user.fullName}
        </button>
      ) : (
        <span
          className="account-avatar"
          title={`${user.fullName} · ${presence}`}
        >
          {src ? (
            <img src={src} alt={user.fullName} />
          ) : (
            <span>{user.fullName.slice(0, 1)}</span>
          )}
          <i className={`presence-dot presence-${presence}`} />
        </span>
      )}
      {open &&
        createPortal(
          <span
            ref={card}
            id={tooltipId}
            className="profile-hover-card profile-hover-floating profile-hover-visible"
            role="tooltip"
            style={hoverStyle}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
          >
            <span className="profile-hover-cover" style={coverUrl ? { backgroundImage: `url("${coverUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} />
            <span className="profile-hover-avatar">
              <span className="account-avatar account-avatar-large">
                {src ? (
                  <img src={src} alt="" />
                ) : (
                  <span>{user.fullName.slice(0, 1)}</span>
                )}
                <i className={`presence-dot presence-${presence}`} />
              </span>
            </span>
            <strong>{user.fullName}</strong>
            {user.username && <small>@{user.username}</small>}
            <span className="profile-hover-role">
              {roleLabel[user.role]} ·{' '}
              <i className={`presence-dot presence-${presence}`} /> {presence}
            </span>
            {user.email && (
              <span className="profile-hover-detail">{user.email}</span>
            )}
            {user.profileBio && <span className="profile-hover-detail">{user.profileBio}</span>}
          </span>,
          document.body,
        )}
    </span>
  );
}
export function OnlineAccounts({ currentUser }: { currentUser?: ItUser }) {
  const users = useQuery({
    queryKey: ['it', 'directory'],
    queryFn: directory,
    refetchInterval: 15_000,
  });
  const online = (users.data ?? []).filter(
    (u) => u.role !== 'DEPARTMENT' && u.presence === 'ONLINE',
  );
  const visible = users.data
    ? online.sort(
        (a, b) =>
          Number(b.id === currentUser?.id) - Number(a.id === currentUser?.id) ||
          a.fullName.localeCompare(b.fullName),
      )
    : currentUser?.presence === 'ONLINE'
      ? [currentUser]
      : [];
  return (
    <div className="online-accounts" aria-label="เจ้าหน้าที่ IT ที่ออนไลน์">
      {visible.map((u) => (
        <Avatar key={u.id} user={u} />
      ))}
    </div>
  );
}
export default function AccountProfile({ user }: { user: ItUser }) {
  const client = useQueryClient();
  const [error, setError] = useState('');
  async function status(presence: string) {
    try {
      client.setQueryData(['it-me'], await profile({ presence }));
      await client.invalidateQueries({ queryKey: ['it', 'directory'] });
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <details className="profile-menu">
      <summary>
        <Avatar user={user} />
        <span>
          {user.fullName}
          <small>{roleLabel[user.role]}</small>
        </span>
      </summary>
      <div className="profile-popover">
        <strong>สถานะของฉัน</strong>
        {[
          ['ONLINE', 'Online'],
          ['AWAY', 'Away'],
          ['OFFLINE', 'Offline'],
        ].map(([value, label]) => (
          <button key={value} onClick={() => void status(value)}>
            <i className={`presence-dot presence-${value}`} />
            {label}
            {user.presence === value ? ' ✓' : ''}
          </button>
        ))}
        <Link to="/it/profile">ตั้งค่าโปรไฟล์และรหัสผ่าน</Link>
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}
