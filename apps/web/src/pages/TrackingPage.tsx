import { useState, type CSSProperties, type FormEvent, type FocusEvent, type MouseEvent } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  Link,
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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PriorityBadge } from '@/components/PriorityBadge';
import { StatusBadge } from '@/features/it/StatusBadge';
import { TicketTimeline } from '@/components/TicketTimeline';
import { ReportContent, ImagePreview } from '@/components/ReportContent';
import { statusItems } from '@/features/it/types';
import { DepartmentPicker } from '@/features/tracking/DepartmentPicker';
import { TrackingChat } from '@/features/tracking/TrackingChat';
import {
  trackingFile,
  trackingAvatar,
  markTrackingTicketSeen,
  trackingTicketIsUnread,
  trackingRequest,
  type TrackingDepartment,
  type TrackingDetail,
  type TrackingTicket,
} from '@/features/tracking/api';

export function CopyTicketNumberButton({ ticketNumber }: { ticketNumber: string }) {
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
    <Button type="button" variant="ghost" className="tracking-copy-ticket" onClick={() => void copyTicketNumber()} aria-label={`คัดลอกเลข Ticket ${ticketNumber}`} title="คัดลอกเลข Ticket">
      {copied ? <Check size={16} /> : <Copy size={16} />}
      <span>{copied ? 'คัดลอกแล้ว' : 'Copy'}</span>
    </Button>
  );
}
import '@/features/tracking/tracking.css';

function Status({ status }: { status: TrackingTicket['status'] }) {
  return <StatusBadge status={status} />;
}
function date(value: string) {
  return new Date(value).toLocaleString('th-TH', {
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
      <span className="tracking-profile-cover" />
      <span className="tracking-profile-avatar">{assignee.avatarId && avatar ? <img src={avatar} alt="" /> : assignee.fullName.slice(0, 1)}</span>
      <strong>{assignee.fullName}</strong>
      <small>{role}</small>
      <span className="tracking-profile-presence"><i className={`presence-dot presence-${assignee.presence ?? 'OFFLINE'}`} />{assignee.presence ?? 'OFFLINE'}</span>
    </span>
  </span>;
}

function TaskList({ departmentId }: { departmentId: string }) {
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const grouped = params.get('view') === 'grouped';
  const groups = grouped ? statusItems : [{ key: '' as const, label: 'ล่าสุด' }];
  const [input, setInput] = useState(search);
  const [pages, setPages] = useState<Record<string, number>>({});
  const queries = useQueries({ queries: groups.map((item) => ({
    queryKey: ['tracking-list', departmentId, item.key, search, pages[item.key] ?? 1],
    queryFn: () => trackingRequest<{ department: TrackingDepartment; items: TrackingTicket[]; total: number; pageSize: number }>(
      `${departmentId}/tickets?${new URLSearchParams({ search, status: item.key, page: String(pages[item.key] ?? 1) })}`,
    ),
    refetchInterval: 15_000,
  })) });
  const first = queries.find((query) => query.data)?.data;
  const total = queries.reduce((sum, query) => sum + (query.data?.total ?? 0), 0);
  const refresh = () => { for (const query of queries) void query.refetch(); };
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
    <div className="tracking-department">
      <ClipboardList size={20} />
      <div><strong>{first?.department.name ?? 'งานของแผนก'}</strong><small>{first ? `${first.department.site} / ${first.department.unit}` : 'แผนกที่เลือก'}</small></div>
      <span>{total} งาน</span><Link to="/track">เปลี่ยนแผนก</Link>
    </div>
    <section className="tracking-list-panel">
      <div className="tracking-toolbar">
        <form onSubmit={submit}><Search size={17} /><input aria-label="ค้นหางาน" value={input} maxLength={120} placeholder="เลข Ticket / หัวข้อ / ชื่อผู้แจ้ง" onChange={(event) => setInput(event.target.value)} /><Button type="submit" variant="outline">ค้นหา</Button></form>
        <button type="button" aria-label="โหลดรายการใหม่" onClick={refresh}><RefreshCw size={18} /></button>
        <div className="tracking-view-switch" role="group" aria-label="มุมมองรายการงาน">
          {[{ value: 'latest', label: 'ล่าสุด' }, { value: 'grouped', label: 'แยกหมวดหมู่' }].map((view) => (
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
            <header><h2>{item.key ? <Status status={item.key} /> : 'ล่าสุด · เรียงตามวันที่แจ้ง'}</h2><small>{query.data?.total ?? (query.isPending ? '…' : 0)} งาน</small></header>
{query.isPending ? <p className="tracking-group-empty">กำลังโหลด…</p> : query.isError ? <p className="tracking-group-empty" role="alert">{query.error.message} <button onClick={() => void query.refetch()}>ลองอีกครั้ง</button></p> : query.data.items.length ? <div className="tracking-table-wrap"><table className="tracking-table"><thead><tr><th>Ticket</th><th>หัวข้อ</th><th>ผู้แจ้ง</th><th>ผู้รับผิดชอบ IT</th><th>สถานะ</th><th>ความสำคัญ</th><th>วันที่แจ้ง</th></tr></thead><tbody>{query.data.items.map((ticket) => <tr key={ticket.id} data-status={ticket.status} data-unread={trackingTicketIsUnread(departmentId, ticket, 'status') || trackingTicketIsUnread(departmentId, ticket, 'message')}><td><span className="tracking-ticket-id"><Link to={`/track/${departmentId}/${ticket.id}`} onClick={() => markTrackingTicketSeen(departmentId, ticket)}>{ticket.ticketNumber}</Link>{trackingTicketIsUnread(departmentId, ticket, 'status') && <span className="tracking-update"><span><Bell size={13} /><i /></span>Update</span>}{trackingTicketIsUnread(departmentId, ticket, 'message') && <span className="tracking-new-message"><span><MessageCircle size={13} /><i /></span>New Message</span>}</span></td><td className="tracking-table-title"><Link to={`/track/${departmentId}/${ticket.id}`} onClick={() => markTrackingTicketSeen(departmentId, ticket)}>{ticket.title}</Link></td><td className="tracking-requester" title={ticket.requesterName}>{ticket.requesterName}</td><td>{ticket.assignee ? <TrackingAssignee departmentId={departmentId} assignee={ticket.assignee} /> : 'รอรับงาน'}</td><td className="tracking-status-cell"><Status status={ticket.status} /></td><td><PriorityBadge priority={ticket.priority} /></td><td><time>{date(ticket.createdAt)}</time></td></tr>)}</tbody></table></div> : <p className="tracking-group-empty">ไม่พบงาน</p>}
            {query.data && query.data.total > query.data.pageSize && <footer className="tracking-pagination"><small>หน้า {page} / {Math.ceil(query.data.total / query.data.pageSize)}</small><Button variant="outline" disabled={page === 1} onClick={() => setPages((old) => ({ ...old, [item.key]: page - 1 }))}>ก่อนหน้า</Button><Button variant="outline" disabled={page * query.data.pageSize >= query.data.total} onClick={() => setPages((old) => ({ ...old, [item.key]: page + 1 }))}>ถัดไป</Button></footer>}
          </section>;
        })}
      </div>
      {total === 0 && queries.every((query) => !query.isPending) && <div className="tracking-empty"><ClipboardList size={28} /><p>ไม่พบงานที่ตรงกับการค้นหา</p><Link to="/report">เริ่มแจ้งปัญหาใหม่</Link></div>}
    </section>
  </>;
}

function TaskDetail({
  departmentId,
  ticketId,
}: {
  departmentId: string;
  ticketId: string;
}) {
  const query = useQuery({
    queryKey: ['tracking-ticket', departmentId, ticketId],
    queryFn: () =>
      trackingRequest<TrackingDetail>(`${departmentId}/tickets/${ticketId}`),
    refetchInterval: 10_000,
  });
  if (query.isPending)
    return <p className="tracking-empty">กำลังโหลดรายละเอียด…</p>;
  if (query.isError)
    return (
      <p role="alert" className="tracking-empty">
        {query.error.message}{' '}
        <button onClick={() => void query.refetch()}>ลองอีกครั้ง</button>
      </p>
    );
  const item = query.data;
  return (
    <div className="tracking-detail-grid">
      <section className="tracking-detail-card">
        <div className="tracking-task-top">
          <span className="tracking-ticket-number">
            <strong>{item.ticketNumber}</strong>
            <CopyTicketNumberButton ticketNumber={item.ticketNumber} />
          </span>
          <Status status={item.status} />
          <PriorityBadge priority={item.priority} />
        </div>
        <h2>{item.title}</h2>
        {item.approvalStatus && item.approvalStatus !== 'NOT_REQUIRED' && <p role="status">การอนุมัติ: {({ PENDING: 'รอหัวหน้าอนุมัติ', EVIDENCE_PENDING: 'รอ IT ตรวจหลักฐาน', APPROVED: 'อนุมัติแล้ว', REJECTED: 'ไม่อนุมัติ', NEEDS_INFO: 'ขอข้อมูลเพิ่มเติม — กรุณาส่งรายละเอียดในแชท' } as Record<string, string>)[item.approvalStatus]}</p>}
        <p className="tracking-category">{item.categoryPath}</p>
        <dl>
          <div>
            <dt>ผู้แจ้ง</dt>
            <dd>{item.requesterName}</dd>
          </div>
          <div>
            <dt>ผู้รับผิดชอบ IT</dt>
            <dd>{item.assignee?.fullName ?? 'รอเจ้าหน้าที่รับงาน'}</dd>
          </div>
          <div>
            <dt>แผนก</dt>
            <dd>{item.department.name}</dd>
          </div>
          <div>
            <dt>พื้นที่ / หน่วยงาน</dt>
            <dd>
              {item.department.site} / {item.department.unit}
            </dd>
          </div>
          <div>
            <dt>แจ้งเมื่อ</dt>
            <dd>{date(item.createdAt)}</dd>
          </div>
          {item.resolvedAt && (
            <div>
              <dt>แก้ไขสำเร็จ</dt>
              <dd>{date(item.resolvedAt)}</dd>
            </div>
          )}
          {item.closedAt && (
            <div>
              <dt>ปิดงาน</dt>
              <dd>{date(item.closedAt)}</dd>
            </div>
          )}
        </dl>
        <div className="tracking-description">
          <h3>ปัญหาที่พบ</h3>
          <ReportContent text={item.description} />
        </div>
        {item.pendingReason && (
          <div className="tracking-note">
            <h3>รายละเอียดการรอดำเนินการ</h3>
            <p>{item.pendingReason}</p>
          </div>
        )}
        {item.resolution && (
          <div className="tracking-note resolved">
            <h3>ผลการแก้ไข</h3>
            <ReportContent text={item.resolution} />
          </div>
        )}
        {item.attachments.length > 0 && (
          <div className="tracking-attachments">
            <h3>
              <Paperclip size={16} /> ไฟล์แนบ ({item.attachments.length})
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
        <section className="tracking-history" aria-label="ประวัติการดำเนินงาน">
          <h3>ประวัติการดำเนินงาน</h3>
          <TicketTimeline events={item.history} />
        </section>
      </section>
      <TrackingChat
        key={ticketId}
        departmentId={departmentId}
        ticketId={ticketId}
      />
    </div>
  );
}

export default function TrackingPage() {
  const { departmentId, ticketId } = useParams();
  const navigate = useNavigate();
  return (
    <div className="tracking-page">
      <div className="tracking-head">
        <div>
          <Link
            to={ticketId ? `/track/${departmentId}` : '/'}
            className="tracking-back"
          >
            <ArrowLeft size={16} />
            {ticketId ? 'กลับรายการงาน' : 'หน้าหลัก'}
          </Link>
          <h1>ติดตามงาน</h1>
          <p>
            {ticketId
              ? 'รายละเอียดงานและบทสนทนากับ IT'
              : 'งานแจ้งปัญหาของแผนกคุณ'}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/report">แจ้งปัญหาใหม่</Link>
        </Button>
      </div>
      {!departmentId ? (
        <DepartmentPicker onChoose={(id) => navigate(`/track/${id}`)} />
      ) : ticketId ? (
      <TaskDetail
          key={ticketId}
          departmentId={departmentId}
          ticketId={ticketId}
        />
      ) : (
        <TaskList key={departmentId} departmentId={departmentId} />
      )}
    </div>
  );
}
