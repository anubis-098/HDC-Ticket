import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FileText, Paperclip, Save, LoaderCircle } from 'lucide-react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { staff, ticket, me, request, imageUrl } from '@/features/it/api';
import { TicketReactions } from '@/features/tracking/TicketReactions';
import ItTeamChat from '@/features/it/ItTeamChat';
import { StatusBadge } from '@/features/it/StatusBadge';
import { type ItStatus, type ItTicket } from '@/features/it/types';
import { TicketTimeline } from '@/components/TicketTimeline';
import { CopyTicketButton } from '@/features/it/CopyTicketButton';
import { ReportContent, ImagePreview } from '@/components/ReportContent';
import '@/features/it/ticket-detail.css';
import { approvalLabels } from './ItApprovalsPage';

const actions: { status: ItStatus; label: string; hint: string }[] = [
  { status: 'IN_PROGRESS', label: 'In Progress', hint: 'กำลังดำเนินการ' },
  { status: 'PENDING', label: 'Pending', hint: 'รอข้อมูล / อะไหล่' },
  { status: 'SUCCESS', label: 'Success', hint: 'แก้ไขเรียบร้อย' },
  { status: 'CLOSED', label: 'Closed', hint: 'ตรวจสอบและปิดเคส' },
];
const date = (value: string) => new Date(value).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });

export default function ItTicketDetailPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const identity = useQuery({ queryKey: ['it-me'], queryFn: me });
  const isAdmin = identity.data?.user.role === 'ADMIN';
  const canManage = identity.data?.user.role === 'ADMIN' || identity.data?.user.role === 'SUPPORT';
  const detail = useQuery({ queryKey: ['it', 'ticket', id], queryFn: () => ticket(id), enabled: Boolean(id), refetchInterval: 15_000 });
  const staffList = useQuery({ queryKey: ['it', 'staff'], queryFn: staff, enabled: canManage });
  const [assignee, setAssignee] = useState<string | null>(null);
  const [selected, setSelected] = useState<ItStatus | null>(null);
  const [reason, setReason] = useState('');
  const [resolution, setResolution] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const item = detail.data;
  const assigneeId = assignee ?? item?.assignee?.id ?? '';
  const target = selected ?? item?.status;
  const result = resolution ?? item?.resolution ?? '';
  const closed = item?.status === 'CLOSED';
  const statusChanged = Boolean(target && target !== item?.status);
  const assignmentChanged = assigneeId !== (item?.assignee?.id ?? '');
  const requiresResult = target === 'SUCCESS' || target === 'CLOSED';

  async function save() {
    if (!item || !target) return;
    setError('');
    setNotice('');
    if (!assigneeId) { setError('กรุณาเลือกผู้รับผิดชอบ'); return; }
    if (statusChanged && target === 'PENDING' && reason.trim().length < 3) { setError('กรุณาระบุสิ่งที่รออย่างน้อย 3 ตัวอักษร'); return; }
    if (statusChanged && requiresResult && result.trim().length < 3) { setError('กรุณาบันทึกวิธีแก้ไขอย่างน้อย 3 ตัวอักษร'); return; }
    setBusy(true);
    try {
      const updated = await request<ItTicket>(`/tickets/${id}/${statusChanged ? 'transition' : 'assign'}`, {
        method: 'POST',
        body: JSON.stringify(statusChanged
          ? { status: target, assigneeId, ...(target === 'PENDING' ? { reason } : {}), ...(requiresResult ? { resolution: result } : {}) }
          : { assigneeId }),
      });
      queryClient.setQueryData<ItTicket>(['it', 'ticket', id], (current) => ({ ...current, ...updated }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['it', 'tickets'] }),
        queryClient.invalidateQueries({ queryKey: ['it', 'dashboard'] }),
      ]);
      setAssignee(null); setSelected(null); setReason(''); setResolution(null);
      setNotice('บันทึกข้อมูลเรียบร้อยแล้ว');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'บันทึกไม่สำเร็จ');
    } finally { setBusy(false); }
  }

  if (detail.isPending) return <p className="it-empty">กำลังโหลดรายละเอียด…</p>;
  if (detail.isError || !item) return <p role="alert" className="it-empty">เปิดงานนี้ไม่ได้ <button onClick={() => void detail.refetch()}>ลองอีกครั้ง</button></p>;
  return (
    <div className="ticket-workspace">
      <div className="ticket-workspace-nav">
        <Link to="/it/tickets" className="it-back"><ArrowLeft size={16} /> กลับรายการ Task</Link>
        <span>IT WORKSPACE / TICKET</span>
      </div>
      <div className="ticket-workspace-grid">
        <div className="ticket-document-column">
          <article className="ticket-slip">
            <header className="ticket-slip-header">
              <div><small>CJ LOGISTICS · IT HELPDESK</small><div className="ticket-slip-number"><h1>{item.ticketNumber}</h1><CopyTicketButton ticket={item} /></div><time>{date(item.createdAt)}</time></div>
              <div className="ticket-slip-badges"><StatusBadge status={item.status} /></div>
            </header>
            <h2 className="ticket-slip-title">{item.title}</h2>
            <TicketReactions ticketId={id} user={canManage ? identity.data?.user : undefined} reactions={item.reactions} avatarUrl={imageUrl} area="it" />
            {item.approvalStatus && item.approvalStatus !== 'NOT_REQUIRED' && <section className="ticket-slip-approval" data-status={item.approvalStatus}><strong>{approvalLabels[item.approvalStatus]}</strong><p>หัวหน้างาน: {item.approverEmail}</p><Link to="/it/approvals">เปิดรายการ Approve</Link></section>}
            <dl className="ticket-slip-fields">
              <div><dt>ผู้แจ้ง</dt><dd>{item.requesterName}</dd></div>
              <div><dt>รหัสพนักงาน</dt><dd>{item.employeeId || '—'}</dd></div>
              <div><dt>โทรศัพท์</dt><dd>{item.requesterPhone || '—'}</dd></div>
              <div><dt>อีเมล</dt><dd>{item.requesterEmail || '—'}</dd></div>
              <div><dt>DC / Site · หน่วยงาน</dt><dd>{item.department.businessUnit.site.name} / {item.department.businessUnit.code} {item.department.businessUnit.name}</dd></div>
              <div><dt>แผนก</dt><dd>{item.department.name}</dd></div>
              <div className="ticket-field-wide"><dt>หัวข้อปัญหา</dt><dd>{item.categoryPath || item.category.name}</dd></div>
              {item.location && <div className="ticket-field-wide"><dt>สถานที่</dt><dd>{item.location}</dd></div>}
            </dl>
            <section className="ticket-slip-section"><h3>ปัญหาที่พบ</h3><ReportContent text={item.description} /></section>
            {!!item.attachments?.length && <section className="ticket-slip-section"><h3><Paperclip size={15} /> ไฟล์แนบ ({item.attachments.length})</h3><div className="ticket-slip-files">{item.attachments.map((file) => <div key={file.id} className="ticket-slip-attachment">{file.mime.startsWith('image/') && <ImagePreview src={`/api/v1/it/ticket-attachments/${file.id}`} alt={file.fileName} />}<a href={`/api/v1/it/ticket-attachments/${file.id}`} target="_blank" rel="noreferrer"><FileText size={16} /><span>{file.fileName}</span><small>{(file.size / 1024 / 1024).toFixed(1)} MB</small></a></div>)}</div></section>}
            {(item.pendingReason || item.resolution) && <section className="ticket-slip-section"><h3>{item.pendingReason ? 'สิ่งที่กำลังรอ' : 'ผลการแก้ไข'}</h3><p className="ticket-result">{item.pendingReason || item.resolution}</p>{item.resolvedAt && <small>แก้ไขเสร็จ {date(item.resolvedAt)}</small>}</section>}
            <footer className="ticket-slip-footer"><span>ผู้รับผิดชอบ: {item.assignee?.fullName ?? 'ยังไม่มีผู้รับผิดชอบ'}</span>{item.closedAt && <span>ปิดโดย {item.closedBy?.fullName} · {date(item.closedAt)}</span>}</footer>
          </article>
          <section className="ticket-history" aria-label="ประวัติการดำเนินงาน">
            <h2>ประวัติการดำเนินงาน <span>{item.events?.length ?? 0} รายการ</span></h2>
            <TicketTimeline events={item.events} />
          </section>
        </div>
        <aside className="ticket-tools-column">
          {canManage && <section className="ticket-controls">
            <header><h2>จัดการเคส</h2><StatusBadge status={item.status} /></header>
            <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
              <fieldset disabled={busy || closed}>
                <label htmlFor="ticket-assignee">ผู้รับผิดชอบงาน</label>
                <div className="ticket-assignment"><select id="ticket-assignee" value={assigneeId} onChange={(event) => { setAssignee(event.target.value); setNotice(''); }} disabled={staffList.isPending || staffList.isError || busy || closed}><option value="">เลือกเจ้าหน้าที่ IT</option>{staffList.data?.map((user) => <option key={user.id} value={user.id}>{user.fullName}</option>)}</select><button type="button" onClick={() => { setAssignee(identity.data!.user.id); setNotice(''); }}>รับเอง</button></div>
                {staffList.isError && <p role="alert">โหลดรายชื่อไม่ได้ <button type="button" onClick={() => void staffList.refetch()}>ลองอีกครั้ง</button></p>}
                <label>เปลี่ยนสถานะ</label>
                <div className="ticket-status-picker" role="group" aria-label="เลือกสถานะเคส">{actions.map((action) => <button key={action.status} type="button" data-status={action.status} aria-pressed={target === action.status} disabled={busy || closed || (item.status === 'SUCCESS' ? action.status !== 'CLOSED' || !isAdmin : action.status === 'CLOSED')} onClick={() => { setSelected(action.status); setError(''); setNotice(''); }}><strong>{action.label}</strong><small>{action.status === 'CLOSED' && !isAdmin ? 'Administrator เท่านั้น' : action.hint}</small></button>)}</div>
                {statusChanged && target === 'PENDING' && <label htmlFor="ticket-pending">สิ่งที่กำลังรอ<textarea id="ticket-pending" value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={1000} required placeholder="เช่น รออะไหล่ / รอผู้แจ้งยืนยัน" /></label>}
                {statusChanged && requiresResult && <label htmlFor="ticket-result">วิธีแก้ไข / ผลการดำเนินงาน<textarea id="ticket-result" value={result} onChange={(e) => setResolution(e.target.value)} minLength={3} maxLength={5000} required placeholder="ระบุสิ่งที่ตรวจสอบและวิธีแก้ไข" /></label>}
                {statusChanged && target === 'CLOSED' && <p className="ticket-close-hint">การบันทึกจะปิดเคส พร้อมเก็บผู้ปิดและเวลาปิดงาน</p>}
                {!closed && <Button type="submit" disabled={busy || !assigneeId || (!statusChanged && !assignmentChanged)}>{busy ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />} {busy ? 'กำลังบันทึก…' : 'บันทึกการเปลี่ยนแปลง'}</Button>}
              </fieldset>
            </form>
            {closed && <p className="ticket-close-hint">ปิดเคสแล้ว · {item.closedAt && date(item.closedAt)}</p>}
            {error && <p className="it-form-error" role="alert">{error}</p>}
            {notice && <p className="ticket-save-notice" role="status">{notice}</p>}
            {isAdmin && <details className="delete-task"><summary>ลบ Task</summary><p>พิมพ์ {item.ticketNumber} เพื่อยืนยันการลบงานและประวัติแชทถาวร</p><input aria-label="หมายเลข Ticket เพื่อยืนยันการลบ" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} /><Button variant="outline" disabled={busy || deleteConfirm !== item.ticketNumber} onClick={async () => { setBusy(true); try { await request(`/tickets/${id}/delete`, { method: 'POST', body: '{}' }); await queryClient.invalidateQueries({ queryKey: ['it'] }); navigate('/it/tickets'); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }}>ยืนยันลบถาวร</Button></details>}
          </section>}
          <ItTeamChat key={id} ticketId={id} />
        </aside>
      </div>
    </div>
  );
}
