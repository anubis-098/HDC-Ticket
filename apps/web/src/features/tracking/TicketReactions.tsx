import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SmilePlus } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePublicLanguage } from '@/app/public-language';
import { request as itRequest } from '@/features/it/api';
import type { ItUser, TicketReaction, TicketReactionKind } from '@/features/it/types';
import { userImageUrl, userRequest, useUserSession, userSessionKey } from './user-api';
import './tracking.css';

const options = [
  { kind: 'LIKE', icon: '👍', th: 'ถูกใจ', en: 'Like' },
  { kind: 'LOVE', icon: '❤️', th: 'รักเลย', en: 'Love' },
  { kind: 'HAHA', icon: '😄', th: 'ขำ', en: 'Haha' },
  { kind: 'WOW', icon: '😮', th: 'ว้าว', en: 'Wow' },
  { kind: 'SAD', icon: '😢', th: 'เศร้า', en: 'Sad' },
  { kind: 'THANKS', icon: '🙏', th: 'ขอบคุณ', en: 'Thanks' },
] as const;
type ReactionKind = TicketReactionKind;
const none: TicketReaction[] = [];

export function useTicketReactions(departmentId: string, ticketIds: string[]) {
  const session = useUserSession();
  const user = session.data?.user;
  const ids = [...new Set(ticketIds)].sort();
  const query = useQuery({
    queryKey: ['user-reactions', user?.id, departmentId, ids],
    queryFn: () => userRequest<{ id: string; reactions: TicketReaction[] }[]>(
      '/reactions?' + new URLSearchParams({ tickets: ids.join(',') }),
    ),
    enabled: Boolean(user?.id && user.departmentId === departmentId && ids.length),
    refetchInterval: 15_000,
    retry: false,
  });
  const byTicket = new Map(query.data?.map((row) => [row.id, row.reactions]));
  return { user: user?.departmentId === departmentId ? user : undefined, byTicket };
}

export function TicketReactions({ ticketId, user, reactions = none, avatarUrl = userImageUrl, area = 'user' }: {
  ticketId: string; user?: ItUser; reactions?: TicketReaction[]; avatarUrl?: (id: string) => string; area?: 'user' | 'it';
}) {
  const { t } = usePublicLanguage();
  const client = useQueryClient();
  const id = useId();
  const picker = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [popup, setPopup] = useState<{ kind: ReactionKind | 'picker'; anchor: HTMLButtonElement; left: number; top: number; above: boolean }>();
  const own = reactions.find((reaction) => reaction.user.id === user?.id)?.kind;
  const save = useMutation({
    mutationFn: (kind: ReactionKind | null) => (area === 'it' ? itRequest : userRequest)(`/tickets/${ticketId}/reaction`, {
      method: 'PUT', body: JSON.stringify({ kind }),
    }),
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: ['user-reactions'] }),
      client.invalidateQueries({ queryKey: ['it', 'ticket', ticketId] }),
    ]),
    onError: () => { void client.invalidateQueries({ queryKey: area === 'it' ? ['it-me'] : userSessionKey }); },
  });
  const groups = options.map((option) => ({
    ...option,
    people: reactions.filter(({ kind }) => kind === option.kind),
  })).filter(({ people }) => people.length);
  const activeGroup = groups.find(({ kind }) => kind === popup?.kind);

  function show(kind: ReactionKind | 'picker', anchor: HTMLButtonElement) {
    clearTimeout(closeTimer.current);
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(240, window.innerWidth - 24);
    const above = window.innerHeight - rect.bottom < 210 && rect.top > window.innerHeight - rect.bottom;
    setPopup({
      kind, anchor, above,
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      top: above ? rect.top - 6 : rect.bottom + 6,
    });
  }

  function scheduleClose() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPopup(undefined), 150);
  }

  useEffect(() => () => clearTimeout(closeTimer.current), []);
  useEffect(() => {
    if (!popup) return;
    if (popup.kind === 'picker') panel.current?.querySelector('button')?.focus();
    const close = () => setPopup(undefined);
    const outside = (event: Event) => {
      if (event.target instanceof Node && !popup.anchor.contains(event.target) && !panel.current?.contains(event.target)) close();
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !panel.current?.contains(event.target)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (popup.kind === 'picker') popup.anchor.focus();
      close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', close);
    };
  }, [popup]);

  if (!user && !groups.length) return null;
  return (
    <div className="ticket-reactions">
      {user && <button ref={picker} type="button" className="ticket-reaction-control"
        aria-label={t('เลือก Reaction', 'Choose a reaction')} aria-expanded={popup?.kind === 'picker'}
        onClick={(event) => popup?.kind === 'picker' ? setPopup(undefined) : show('picker', event.currentTarget)}>
        <SmilePlus size={16} aria-hidden="true" />
      </button>}
      {groups.map(({ kind, icon, th, en }) => (
        <button key={kind} type="button" className="ticket-reaction-control"
          data-own={own === kind} aria-label={t(th, en)} aria-describedby={popup?.kind === kind ? id : undefined}
          onMouseEnter={(event) => show(kind, event.currentTarget)} onMouseLeave={scheduleClose}
          onFocus={(event) => show(kind, event.currentTarget)} onBlur={scheduleClose}
          onClick={(event) => show(kind, event.currentTarget)}>
          {icon}
        </button>
      ))}
      {popup && (popup.kind === 'picker' || activeGroup) && createPortal(
        <div ref={panel} id={id} className="ticket-reaction-popup"
          role={activeGroup ? 'tooltip' : 'group'} aria-label={activeGroup ? undefined : t('เลือก Reaction', 'Choose a reaction')}
          style={{ left: popup.left, top: popup.top, transform: popup.above ? 'translateY(-100%)' : undefined }}
          onMouseEnter={() => clearTimeout(closeTimer.current)}
          onMouseLeave={activeGroup ? scheduleClose : undefined}>
          {activeGroup ? <ul className="ticket-reaction-people">
            {activeGroup.people.map(({ user: profile }) => <li key={profile.id}>
              <span className="ticket-reaction-avatar" aria-hidden="true">
                {profile.avatarId ? <img src={avatarUrl(profile.avatarId)} alt="" /> : profile.fullName.slice(0, 1)}
              </span>
              <span>{profile.fullName}</span>
              <span aria-hidden="true">{activeGroup.icon}</span>
            </li>)}
          </ul> : <div className="ticket-reaction-menu">
            {options.map(({ kind, icon, th, en }) => <button key={kind} type="button" disabled={save.isPending}
              aria-label={t(th, en)} aria-pressed={own === kind} title={t(th, en)}
              onClick={() => {
                setPopup(undefined);
                picker.current?.focus();
                save.mutate(own === kind ? null : kind);
              }}>{icon}</button>)}
          </div>}
        </div>, document.body)}
      {save.isError && <small className="ticket-reaction-error" role="alert">{t('บันทึก Reaction ไม่สำเร็จ', 'Could not save reaction')}</small>}
    </div>
  );
}
