import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCheck, CheckCircle2, Clock3, FileCheck2, Inbox, Search, ShieldCheck, UserRound, X, XCircle, MessageSquareMore } from 'lucide-react';
import '@/features/it/approvals.css';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { me, request } from '@/features/it/api';
import { Button } from '@/components/ui/button';

export type ApprovalItem = { id: string; ticketNumber: string; title: string; requesterName: string; createdAt: string; approvalStatus: string; approverEmail: string | null; approverId: string | null; approvalMethod: string };
export const approvalLabels: Record<string, string> = { PENDING: 'รอหัวหน้าอนุมัติ', EVIDENCE_PENDING: 'รอตรวจหลักฐาน', NEEDS_INFO: 'ขอข้อมูลเพิ่มเติม', APPROVED: 'อนุมัติแล้ว', REJECTED: 'ไม่อนุมัติ', NOT_REQUIRED: 'ไม่ต้องอนุมัติ' };
export default function ItApprovalsPage() {
  const client = useQueryClient();
  const identity = useQuery({ queryKey: ['it-me'], queryFn: me });
  const query = useQuery({ queryKey: ['it', 'approvals'], queryFn: () => request<ApprovalItem[]>('/approvals'), refetchInterval: 5000 });
  const [search, setSearch] = useState('');
  const [decision, setDecision] = useState('APPROVED');
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<ApprovalItem | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (selected && !dialog.current?.open) dialog.current?.showModal();
    if (!selected && dialog.current?.open) dialog.current.close();
  }, [selected]);
  async function decide(decision: string) {
    if (!selected || busy) return;
    setBusy(true); setError('');
    try {
      await request(`/approvals/${selected.id}/decision`, { method: 'POST', body: JSON.stringify({ decision, reason }) });
      setSelected(null); setReason(''); await client.invalidateQueries({ queryKey: ['it'] });
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const waiting = (t: ApprovalItem) => ['PENDING', 'EVIDENCE_PENDING', 'NEEDS_INFO'].includes(t.approvalStatus);
  const items = (query.data ?? []).filter((t) => [t.ticketNumber, t.title, t.requesterName, t.approverEmail ?? ''].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const date = (value: string) => new Date(value).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const choices = [
    { value: 'APPROVED', label: 'อนุมัติ', hint: 'ให้ IT ดำเนินการต่อ', icon: CheckCircle2 },
    { value: 'NEEDS_INFO', label: 'ขอข้อมูลเพิ่ม', hint: 'ระบุรายละเอียดที่ต้องการ', icon: MessageSquareMore },
    { value: 'REJECTED', label: 'ไม่อนุมัติ', hint: 'ระบุเหตุผลให้ผู้แจ้งทราบ', icon: XCircle },
  ];
  return <div className="approval-page">
    <header className="approval-heading"><div><span className="approval-eyebrow">APPROVAL CENTER</span><h1><ShieldCheck size={30} /> Approve</h1><p>ตรวจสอบคำขอและติดตามผลการอนุมัติในที่เดียว</p></div><span className="approval-total">{query.data?.length ?? 0}<small>คำขอทั้งหมด</small></span></header>
    <label className="approval-search"><Search size={19} /><input aria-label="ค้นหาคำขออนุมัติ" placeholder="ค้นหาเลข Ticket, หัวข้อ, ผู้แจ้ง หรืออีเมล…" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
    {query.isError && <p role="alert" className="approval-error">{query.error.message} <button onClick={() => void query.refetch()}>ลองอีกครั้ง</button></p>}
    <div className="approval-board">{[true, false].map((pending) => {
      const rows = items.filter((t) => waiting(t) === pending);
      return <section className={`approval-lane ${pending ? 'pending' : 'completed'}`} key={String(pending)}>
        <header className="approval-lane-heading"><span className="approval-lane-icon">{pending ? <Clock3 size={21} /> : <CheckCheck size={21} />}</span><div><h2>{pending ? 'รอพิจารณา' : 'ดำเนินการแล้ว'}</h2><p>{pending ? 'คำขอที่ยังรอผลการอนุมัติ' : 'ประวัติคำขอที่พิจารณาเรียบร้อย'}</p></div><b>{rows.length}</b></header>
        <div className="approval-lane-body">{query.isPending ? <p className="approval-empty">กำลังโหลดคำขอ…</p> : !rows.length ? <div className="approval-empty"><Inbox size={34} /><strong>{search ? 'ไม่พบคำขอที่ค้นหา' : pending ? 'ไม่มีคำขอรอพิจารณา' : 'ยังไม่มีรายการที่ดำเนินการแล้ว'}</strong><span>{search ? 'ลองเปลี่ยนคำค้นหา' : 'คำขอจะแสดงที่นี่เมื่อมีรายการ'}</span></div> : rows.map((t) => <article className="approval-card" key={t.id}>
          <div className="approval-card-top"><Link to={`/it/tickets/${t.id}`}>{t.ticketNumber}</Link><span className={`approval-status status-${t.approvalStatus}`}>{approvalLabels[t.approvalStatus] ?? t.approvalStatus}</span></div>
          <h3><Link to={`/it/tickets/${t.id}`}>{t.title}</Link></h3>
          <div className="approval-person"><span className="approval-avatar"><UserRound size={18} /></span><div><strong>{t.requesterName}</strong><small>ผู้แจ้ง · {date(t.createdAt)}</small></div></div>
          <div className="approval-recipient"><span>ผู้อนุมัติ</span><strong>{t.approverEmail || '—'}</strong></div>
          <footer><span><FileCheck2 size={15} />{t.approvalMethod === 'EVIDENCE' ? 'ตรวจหลักฐานแนบ' : 'อนุมัติผ่านระบบ'}</span>{pending && (identity.data?.user.role === 'MANAGER' && identity.data.user.id === t.approverId && t.approvalMethod === 'SYSTEM' || ['ADMIN', 'SUPPORT'].includes(identity.data?.user.role ?? '') && t.approvalMethod === 'EVIDENCE') ? <Button onClick={() => { setSelected(t); setDecision('APPROVED'); setReason(''); setError(''); }}>พิจารณาคำขอ <ArrowUpRight size={16} /></Button> : <Link className="approval-detail-link" to={`/it/tickets/${t.id}`}>ดูรายละเอียด <ArrowUpRight size={15} /></Link>}</footer>
        </article>)}</div>
      </section>;
    })}</div>
    <dialog ref={dialog} className="approval-dialog" aria-labelledby="approval-dialog-title" onCancel={(e) => { e.preventDefault(); if (!busy) setSelected(null); }}>
      {selected && <><header><span className="approval-dialog-symbol"><ShieldCheck size={27} /></span><div><span className="approval-eyebrow">REVIEW REQUEST</span><h2 id="approval-dialog-title">พิจารณาคำขอ</h2></div><button className="approval-close" aria-label="ปิดหน้าต่างพิจารณา" disabled={busy} onClick={() => setSelected(null)}><X size={21} /></button></header>
        <div className="approval-dialog-body"><section className="approval-request-summary"><span>{selected.ticketNumber}</span><h3>{selected.title}</h3><p>{selected.requesterName} · {date(selected.createdAt)}</p><Link to={`/it/tickets/${selected.id}`} onClick={() => setSelected(null)}>เปิดรายละเอียด แชท และหลักฐาน <ArrowUpRight size={17} /></Link></section>
          <fieldset className="approval-decisions" disabled={busy}><legend>ผลการพิจารณา</legend>{choices.map(({ value, label, hint, icon: Icon }) => <label key={value} className={`approval-choice choice-${value}${decision === value ? ' selected' : ''}`}><input type="radio" name="approval-decision" value={value} checked={decision === value} onChange={() => setDecision(value)} /><Icon size={21} /><span><strong>{label}</strong><small>{hint}</small></span></label>)}</fieldset>
          <label className="approval-reason">{decision === 'APPROVED' ? 'หมายเหตุ (ถ้ามี)' : 'เหตุผล / ข้อมูลที่ต้องการ *'}<textarea rows={3} value={reason} maxLength={1000} disabled={busy} placeholder={decision === 'APPROVED' ? 'เพิ่มหมายเหตุประกอบการอนุมัติ…' : 'ระบุเหตุผลเพื่อให้ผู้แจ้งดำเนินการต่อได้…'} onChange={(e) => setReason(e.target.value)} /><small>{reason.length}/1,000</small></label>
          {error && <p role="alert" className="approval-error">{error}</p>}
        </div><footer className="approval-dialog-footer"><Button disabled={busy} variant="outline" onClick={() => setSelected(null)}>ยกเลิก</Button><Button className={`approval-confirm confirm-${decision}`} disabled={busy || decision !== 'APPROVED' && !reason.trim()} onClick={() => void decide(decision)}>{busy ? 'กำลังบันทึก…' : `ยืนยัน${choices.find((c) => c.value === decision)?.label}`}</Button></footer></>}
    </dialog>
  </div>;
}
