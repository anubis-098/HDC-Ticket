import { TicketReactions, useTicketReactions } from '@/features/tracking/TicketReactions';
import { useUserSession } from '@/features/tracking/user-api';
import { localizedCategory } from '@/lib/category-label';
import { usePublicLanguage } from '@/app/public-language';
import { useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type FocusEvent, type MouseEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  MessageCircle,
  Search,
  RefreshCw,
  Paperclip,
  ClipboardList,
  Copy,
  Check,
  CircleCheck,
  Clock3,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/features/it/StatusBadge';
import { TicketTimeline } from '@/components/TicketTimeline';
import { ReportContent, ImagePreview } from '@/components/ReportContent';
import { statusItems, type ItUser, type TicketReaction } from '@/features/it/types';
import { DepartmentPicker } from '@/features/tracking/DepartmentPicker';
import { TrackingChat } from '@/features/tracking/TrackingChat';
import {
  trackingFile,
  trackingAvatar,
  markTrackingTicketSeen,
  trackingTicketIsUnread,
  trackingRequest,
  type TrackingDepartment,
  type TrackingSummary,
  type TrackingDetail,
  type TrackingTicket,
} from '@/features/tracking/api';

export function CopyTicketNumberButton({ ticketNumber }: { ticketNumber: string }) {
  const { t } = usePublicLanguage();
  const [copied, setCopied] = useState(false);

  async function copyTicketNumber() {
    try {
      await navigator.clipboard.writeText(ticketNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button type="button" variant="ghost" className="tracking-copy-ticket" onClick={() => void copyTicketNumber()} aria-label={t(`คัดลอกหมายเลข Ticket ${ticketNumber}`, `Copy ticket number ${ticketNumber}`)}>
      {copied ? <Check size={16} /> : <Copy size={16} />}
      <span>{copied ? t('คัดลอกแล้ว', "Copied") : t("คัดลอกหมายเลข Ticket", "Copy ticket number")}</span>
    </Button>
  );
}
import '@/features/tracking/tracking.css';

const englishStatus: Record<TrackingTicket['status'], string> = {
  NEW_TASK: 'New', IN_PROGRESS: 'In progress', PENDING: 'Pending', SUCCESS: 'Resolved', CLOSED: 'Closed',
};

function Status({ status }: { status: TrackingTicket['status'] }) {
  const { language } = usePublicLanguage();
  return <StatusBadge status={status} label={language === 'en' ? englishStatus[status] : undefined} />;
}
function date(value: string, locale: string) {
  return new Date(value).toLocaleString(locale, {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function TrackingAssignee({
  departmentId,
  assignee,
}: {
  departmentId: string;
  assignee: NonNullable<TrackingTicket['assignee']>;
}) {
  const [style, setStyle] = useState<CSSProperties>({});
  function position(event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const center = Math.min(Math.max(rect.left + rect.width / 2, 130), window.innerWidth - 130);
    const above = rect.top > 190;
    setStyle({ position: 'fixed', left: center, top: above ? rect.top - 8 : rect.bottom + 8, transform: above ? 'translate(-50%, -100%)' : 'translate(-50%, 0)' });
  }
  const role = assignee.role === 'ADMIN' ? 'Administrator' : 'Super Admin';
  const avatar = assignee.id ? trackingAvatar(departmentId, assignee.id) : '';
  return <span className="tracking-assignee" tabIndex={0} onMouseEnter={position} onFocus={position}>
    <span className="tracking-assignee-name">{assignee.fullName}</span>
    <span className="tracking-profile-hover" role="tooltip" style={style}>
      <span className="tracking-profile-cover">{assignee.id && assignee.coverId && <img src={trackingAvatar(departmentId, assignee.id, 'cover')} alt="" />}</span>
      <span className="tracking-profile-avatar">{assignee.avatarId && avatar ? <img src={avatar} alt="" /> : assignee.fullName.slice(0, 1)}</span>
      <strong>{assignee.fullName}</strong>
      <small>{role}</small>
      <span className="tracking-profile-presence"><i className={`presence-dot presence-${assignee.presence ?? 'OFFLINE'}`} />{assignee.presence ?? 'OFFLINE'}</span>
    </span>
  </span>;
}

function TrackingTicketActivity({ anchor, unread, showMessage, showStatus }: {
  anchor: RefObject<HTMLSpanElement | null>;
  unread: boolean;
  showMessage: boolean;
  showStatus: boolean;
}) {
  const { t } = usePublicLanguage();
  const [position, setPosition] = useState<{ left: number; top: number; side: 'left' | 'below' }>();

  useLayoutEffect(() => {
    const element = anchor.current;
    const section = element?.closest('.tracking-status-section');
    if (!element || !section) return;
    let frame = 0;
    function update() {
      if (!element || !section) return;
      const bounds = element.getBoundingClientRect();
      const edge = section.getBoundingClientRect().left;
      const next = edge >= 112
        ? { left: edge - 8, top: bounds.top + bounds.height / 2, side: 'left' as const }
        : { left: Math.max(8, edge), top: bounds.bottom + 3, side: 'below' as const };
      setPosition((previous) => previous?.left === next.left && previous.top === next.top && previous.side === next.side ? previous : next);
    }
    function queueUpdate() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(update);
    }
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queueUpdate);
    observer?.observe(section);
    observer?.observe(element);
    if (section.parentElement) observer?.observe(section.parentElement);
    window.addEventListener('scroll', queueUpdate, true);
    window.addEventListener('resize', queueUpdate);
    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queueUpdate, true);
      window.removeEventListener('resize', queueUpdate);
    };
  }, [anchor]);

  return createPortal(
    <span className="tracking-ticket-activity" data-visible={Boolean(position) && unread}
      data-side={position?.side} style={position && { left: position.left, top: position.top }} aria-hidden={!unread}>
      {showMessage && <span><MessageCircle size={12} aria-hidden="true" />{t('ข้อความใหม่', 'New Message')}</span>}
      {showStatus && <span><Bell size={12} aria-hidden="true" />{t('อัปเดตสถานะ', 'Status Update')}</span>}
    </span>,
    document.body,
  );
}

function TrackingTicketRow({ ticket, departmentId, user, reactions }: {
  ticket: TrackingTicket;
  departmentId: string;
  user?: ItUser;
  reactions?: TicketReaction[];
}) {
  const { t, locale } = usePublicLanguage();
  const anchor = useRef<HTMLSpanElement>(null);
  const [dismissed, setDismissed] = useState<{ status?: string; message?: string }>();
  const statusUnread = ticket.statusUpdatedAt !== dismissed?.status && trackingTicketIsUnread(departmentId, ticket, 'status');
  const messageUnread = ticket.messageActivityAt !== dismissed?.message && trackingTicketIsUnread(departmentId, ticket, 'message');
  const unread = statusUnread || messageUnread;
  const showStatus = unread ? statusUnread : Boolean(dismissed?.status && dismissed.status === ticket.statusUpdatedAt);
  const showMessage = unread ? messageUnread : Boolean(dismissed?.message && dismissed.message === ticket.messageActivityAt);
  const href = `/track/${departmentId}/${ticket.id}`;

  function dismissActivity() {
    if (!unread) return;
    markTrackingTicketSeen(departmentId, ticket);
    setDismissed((previous) => ({
      status: statusUnread ? ticket.statusUpdatedAt ?? undefined : previous?.status,
      message: messageUnread ? ticket.messageActivityAt ?? undefined : previous?.message,
    }));
  }

  return (
    <tr className="ticket-list-row" data-status={ticket.status} data-unread={unread}>
      <td>
        <span className="tracking-ticket-anchor" ref={anchor}>
          <Link to={href} onMouseEnter={dismissActivity} onFocus={dismissActivity} onClick={dismissActivity}>{ticket.ticketNumber}</Link>
        </span>
        {(showStatus || showMessage) && <TrackingTicketActivity anchor={anchor} unread={unread} showStatus={showStatus} showMessage={showMessage} />}
        {user && <TicketReactions ticketId={ticket.id} user={user} reactions={reactions} />}
      </td>
      <td className="tracking-table-title"><Link to={href} onClick={dismissActivity}>{ticket.title}</Link></td>
      <td className="tracking-requester" title={ticket.requesterName}>{ticket.requesterName}</td>
      <td>{ticket.assignee ? <TrackingAssignee departmentId={departmentId} assignee={ticket.assignee} /> : t('รอรับงาน', 'Unassigned')}</td>
      <td className="tracking-status-cell"><Status status={ticket.status} /></td>
      <td><time>{date(ticket.createdAt, locale)}</time></td>
    </tr>
  );
}

function TaskList({ departmentId }: { departmentId: string }) {
  const { t, locale, language } = usePublicLanguage();
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const grouped = params.get('view') === 'grouped';
  const groups = grouped ? statusItems : [{ key: '' as const, label: t('ล่าสุด', "Latest") }];
  const [input, setInput] = useState(search);
  const [pages, setPages] = useState<Record<string, number>>({});
  const overview = useQuery({
    queryKey: ['tracking-summary', departmentId],
    queryFn: () => trackingRequest<TrackingSummary>(`${departmentId}/summary`),
    refetchInterval: 15_000,
  });
  const queries = useQueries({ queries: groups.map((item) => ({
    queryKey: ['tracking-list', departmentId, item.key, search, pages[item.key] ?? 1],
    queryFn: () => trackingRequest<{ department: TrackingDepartment; items: TrackingTicket[]; total: number; pageSize: number }>(
      `${departmentId}/tickets?${new URLSearchParams({ search, status: item.key, page: String(pages[item.key] ?? 1) })}`,
    ),
    refetchInterval: 15_000,
  })) });
  const reactionState = useTicketReactions(departmentId, queries.flatMap((query) => query.data?.items.map(({ id }) => id) ?? []));
  const department = overview.data?.department ?? queries.find((query) => query.data)?.data?.department;
  const total = queries.reduce((sum, query) => sum + (query.data?.total ?? 0), 0);
  const refresh = () => {
    void overview.refetch();
    for (const query of queries) void query.refetch();
  };
  const metrics = [
    { key: 'total', label: t('เปิดทั้งหมด', 'Total opened'), Icon: ClipboardList },
    { key: 'completed', label: t('สำเร็จ / ปิดแล้ว', 'Completed / closed'), Icon: CircleCheck },
    { key: 'remaining', label: t('งานคงเหลือ', 'Remaining'), Icon: Clock3 },
  ] as const;
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = input.trim();
    setPages({});
    const updated = new URLSearchParams(params);
    if (next) updated.set('search', next);
    else updated.delete('search');
    setParams(updated);
  }
  return <>
    <section className="tracking-overview" aria-label={t('ภาพรวม Ticket ของแผนก', 'Department ticket overview')}>
      <div className="tracking-overview-head">
        <div>
          <p>{department ? `${department.site} / ${department.unit}` : t('แผนกที่เลือก', 'Selected department')}</p>
          <h2>{department?.name ?? t('งานของแผนก', 'Department tickets')}</h2>
        </div>
        <Link to="/track">{t('เปลี่ยนแผนก', 'Change department')} <ArrowLeft size={14} aria-hidden="true" /></Link>
      </div>
      <ul className="tracking-overview-metrics" aria-busy={overview.isPending}>
        {metrics.map(({ key, label, Icon }) => (
          <li key={key} className={`tracking-overview-stat tracking-overview-${key}`}>
            <span className="tracking-overview-icon"><Icon size={19} aria-hidden="true" /></span>
            <span className="tracking-overview-label">{label}</span>
            <strong>{overview.data ? overview.data[key].toLocaleString(locale) : overview.isPending ? '…' : '—'}</strong>
          </li>
        ))}
      </ul>
      {overview.isError && <p className="tracking-overview-error" role="alert">
        {t('โหลดสรุปงานไม่สำเร็จ', 'Could not load the summary.')} <button type="button" onClick={() => void overview.refetch()}>{t('ลองอีกครั้ง', 'Try again')}</button>
      </p>}
    </section>
    <section className="tracking-list-panel">
      <div className="tracking-toolbar">
        <form onSubmit={submit}><Search size={17} /><input aria-label={t("ค้นหางาน", "Search tickets")} value={input} maxLength={120} placeholder={t("เลข Ticket / หัวข้อ / ชื่อผู้แจ้ง", "Ticket number / subject / requester")} onChange={(event) => setInput(event.target.value)} /><Button type="submit" variant="outline">{t("ค้นหา", "Search")}</Button></form>
        <button type="button" aria-label={t("โหลดรายการใหม่", "Refresh tickets")} onClick={refresh}><RefreshCw size={18} /></button>
        <div className="tracking-view-switch" role="group" aria-label={t("มุมมองรายการงาน", "Ticket list view")}>
          {[{ value: 'latest', label: t('ล่าสุด', "Latest") }, { value: 'grouped', label: t('แยกหมวดหมู่', "Group by status") }].map((view) => (
            <button key={view.value} type="button" aria-pressed={(grouped ? 'grouped' : 'latest') === view.value} onClick={() => {
              const updated = new URLSearchParams(params);
              updated.set('view', view.value);
              setParams(updated);
              setPages({});
            }}>{view.label}</button>
          ))}
        </div>
      </div>
      <div className="tracking-status-groups">
        {groups.map((item, index) => {
          const query = queries[index];
          const page = pages[item.key] ?? 1;
          return <section className="tracking-status-section" key={item.key}>
            <header><h2>{item.key ? <Status status={item.key} /> : t('ล่าสุด · เรียงตามวันที่แจ้ง', "Latest · sorted by submission date")}</h2><small>{query.data?.total ?? (query.isPending ? '…' : 0)} {t("งาน", "tickets")}</small></header>
            {query.isPending ? <p className="tracking-group-empty">{t("กำลังโหลด…", "Loading…")}</p>
              : query.isError ? <p className="tracking-group-empty" role="alert">{language === 'en' ? 'Could not load tickets.' : query.error.message} <button onClick={() => void query.refetch()}>{t("ลองอีกครั้ง", "Try again")}</button></p>
              : query.data.items.length ? (
                <div className="tracking-table-wrap">
                  <table className="tracking-table">
                    <thead><tr><th>Ticket</th><th>{t("หัวข้อ", "Subject")}</th><th>{t("ผู้แจ้ง", "Requester")}</th><th>{t("ผู้รับผิดชอบ IT", "IT assignee")}</th><th>{t("สถานะ", "Status")}</th><th>{t("วันที่แจ้ง", "Submitted on")}</th></tr></thead>
                    <tbody>{query.data.items.map((ticket) => (
                      <TrackingTicketRow key={ticket.id} ticket={ticket} departmentId={departmentId}
                        user={reactionState.user} reactions={reactionState.byTicket.get(ticket.id)} />
                    ))}</tbody>
                  </table>
                </div>
              ) : <p className="tracking-group-empty">{t("ไม่พบงาน", "No tickets found")}</p>}
            {query.data && query.data.total > query.data.pageSize && <footer className="tracking-pagination"><small>{t("หน้า", "Page")} {page} / {Math.ceil(query.data.total / query.data.pageSize)}</small><Button variant="outline" disabled={page === 1} onClick={() => setPages((old) => ({ ...old, [item.key]: page - 1 }))}>{t("ก่อนหน้า", "Previous")}</Button><Button variant="outline" disabled={page * query.data.pageSize >= query.data.total} onClick={() => setPages((old) => ({ ...old, [item.key]: page + 1 }))}>{t("ถัดไป", "Next")}</Button></footer>}
          </section>;
        })}
      </div>
      {total === 0 && queries.every((query) => !query.isPending) && <div className="tracking-empty"><ClipboardList size={28} /><p>{t("ไม่พบงานที่ตรงกับการค้นหา", "No tickets match your search.")}</p><Link to="/report">{t("เริ่มแจ้งปัญหาใหม่", "Report a new issue")}</Link></div>}
    </section>
  </>;
}

function TaskDetail({
  departmentId,
  ticketId,
  accountId,
}: {
  departmentId: string;
  ticketId: string;
  accountId?: string;
}) {
  const { t, locale, language } = usePublicLanguage();
  const query = useQuery({
    queryKey: ['tracking-ticket', departmentId, ticketId],
    queryFn: () =>
      trackingRequest<TrackingDetail>(`${departmentId}/tickets/${ticketId}`),
    refetchInterval: 10_000,
  });
  const reactionState = useTicketReactions(departmentId, [ticketId]);
  if (query.isPending)
    return <p className="tracking-empty">{t("กำลังโหลดรายละเอียด…", "Loading ticket details…")}</p>;
  if (query.isError)
    return (
      <p role="alert" className="tracking-empty">
        {query.error.message}{' '}
        <button onClick={() => void query.refetch()}>{t("ลองอีกครั้ง", "Try again")}</button>
      </p>
    );
  const item = query.data;
  return (
    <div className="tracking-detail-grid">
      <section className="tracking-detail-card">
        <div className="tracking-task-top">
          <span className="tracking-ticket-number">
            <strong>{item.ticketNumber}</strong>
            <Status status={item.status} />
          </span>
          <CopyTicketNumberButton ticketNumber={item.ticketNumber} />
        </div>
        <h2>{item.title}</h2>
        {item.approvalStatus && item.approvalStatus !== 'NOT_REQUIRED' && <p role="status" className="tracking-approval" data-status={item.approvalStatus}>{t("การอนุมัติ:", "Approval:")} {({ PENDING: t('รอหัวหน้าอนุมัติ', "Waiting for manager approval"), EVIDENCE_PENDING: t('รอ IT ตรวจหลักฐาน', "Waiting for IT to review evidence"), APPROVED: t('อนุมัติแล้ว', "Approved"), REJECTED: t('ไม่อนุมัติ', "Rejected"), NEEDS_INFO: t('ขอข้อมูลเพิ่มเติม — กรุณาส่งรายละเอียดในแชท', "More information needed. Please send details in the chat.") } as Record<string, string>)[item.approvalStatus]}</p>}
        {reactionState.user && <TicketReactions ticketId={ticketId} user={reactionState.user} reactions={reactionState.byTicket.get(ticketId)} />}
        <p className="tracking-category">{item.categorySegments?.map((category) => localizedCategory(category, language)).join(' / ') || item.categoryPath}</p>
        <dl>
          <div>
            <dt>{t("ผู้แจ้ง", "Requester")}</dt>
            <dd>{item.requesterName}</dd>
          </div>
          <div>
            <dt>{t("ผู้รับผิดชอบ IT", "IT assignee")}</dt>
            <dd>{item.assignee?.fullName ?? t('รอเจ้าหน้าที่รับงาน', "Waiting for IT to claim the ticket")}</dd>
          </div>
          <div>
            <dt>{t("แผนก", "Department")}</dt>
            <dd>{item.department.name}</dd>
          </div>
          <div>
            <dt>{t("พื้นที่ / หน่วยงาน", "Site / Business unit")}</dt>
            <dd>
              {item.department.site} / {item.department.unit}
            </dd>
          </div>
          <div>
            <dt>{t("แจ้งเมื่อ", "Submitted")}</dt>
            <dd>{date(item.createdAt, locale)}</dd>
          </div>
          {item.resolvedAt && (
            <div>
              <dt>{t("แก้ไขสำเร็จ", "Resolved")}</dt>
              <dd>{date(item.resolvedAt, locale)}</dd>
            </div>
          )}
          {item.closedAt && (
            <div>
              <dt>{t("ปิดงาน", "Closed")}</dt>
              <dd>{date(item.closedAt, locale)}</dd>
            </div>
          )}
        </dl>
        <div className="tracking-description">
          <h3>{t("ปัญหาที่พบ", "Issue description")}</h3>
          <ReportContent text={item.description} />
        </div>
        {item.pendingReason && (
          <div className="tracking-note">
            <h3>{t("รายละเอียดการรอดำเนินการ", "Pending reason")}</h3>
            <p>{item.pendingReason}</p>
          </div>
        )}
        {item.resolution && (
          <div className="tracking-note resolved">
            <h3>{t("ผลการแก้ไข", "Resolution")}</h3>
            <ReportContent text={item.resolution} />
          </div>
        )}
        {item.attachments.length > 0 && (
          <div className="tracking-attachments">
            <h3>
              <Paperclip size={16} /> {t("ไฟล์แนบ (", "Attachments (")}{item.attachments.length})
            </h3>
            {item.attachments.map((file) => (
              <div key={file.id}>
                {file.mime.startsWith('image/') && (
                  <ImagePreview
                    src={trackingFile(departmentId, ticketId, file.id)}
                    alt={file.fileName}
                  />
                )}
                <a
                  href={trackingFile(departmentId, ticketId, file.id)}
                  download
                >
                  <Paperclip size={15} />
                  {file.fileName}
                  <small>{(file.size / 1024 / 1024).toFixed(1)} MB</small>
                </a>
              </div>
            ))}
          </div>
        )}
        <section className="tracking-history" aria-label={t("ประวัติการดำเนินงาน", "Activity history")}>
          <h3>{t("ประวัติการดำเนินงาน", "Activity history")}</h3>
          <TicketTimeline events={item.history} />
        </section>
      </section>
      <TrackingChat
        key={ticketId}
        departmentId={departmentId}
        ticketId={ticketId}
        accountId={accountId}
      />
    </div>
  );
}

export default function TrackingPage() {
  const { t } = usePublicLanguage();
  const { departmentId, ticketId } = useParams();
  const [params] = useSearchParams();
  const session = useUserSession();
  const navigate = useNavigate();
  const canAutoSelect = !departmentId && !params.has('choose');
  const accountDepartment = session.data?.user?.departmentId;
  if (canAutoSelect && accountDepartment) return <Navigate to={`/track/${accountDepartment}`} replace />;
  return (
    <div className="tracking-page">
      <div className="tracking-head">
        <div>
          <Link
            to={ticketId ? `/track/${departmentId}` : '/'}
            className="tracking-back"
          >
            <ArrowLeft size={16} />
            {ticketId ? t('กลับรายการงาน', "Back to tickets") : t('หน้าหลัก', "Home")}
          </Link>
          <h1>{t("ติดตามงาน", "Track a ticket")}</h1>
          <p>
            {ticketId
              ? t('รายละเอียดงานและบทสนทนากับ IT', "Ticket details and conversation with IT")
              : t('งานแจ้งปัญหาของแผนกคุณ', "Tickets reported by your department")}
          </p>
        </div>
        <div className="tracking-header-actions">
        {session.data?.user && <Button asChild variant="ghost"><Link to="/user/profile">{t("โปรไฟล์ของฉัน", "My profile")}</Link></Button>}
        <Button asChild variant="outline">
          <Link to="/report">{t("แจ้งปัญหาใหม่", "Report a new issue")}</Link>
        </Button>
        </div>
      </div>
      {canAutoSelect && session.isPending ? (
        <p className="tracking-empty" role="status">{t('กำลังตรวจสอบแผนก…', 'Checking your department…')}</p>
      ) : !departmentId ? (
        <DepartmentPicker onChoose={(id) => navigate(`/track/${id}`)} />
      ) : ticketId ? (
      <TaskDetail
          key={ticketId}
          departmentId={departmentId}
          ticketId={ticketId}
          accountId={session.data?.user?.id}
        />
      ) : (
        <TaskList key={departmentId} departmentId={departmentId} />
      )}
    </div>
  );
}
