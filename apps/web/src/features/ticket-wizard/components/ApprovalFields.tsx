import { useQuery } from '@tanstack/react-query';
import { useFormContext, useWatch } from 'react-hook-form';
import { useEffect, useState } from 'react';
import { getCategories } from '../api/ticketWizard.api';
import type { TicketDraft } from '../types';

export function ApprovalFields({ onEvidenceSelected }: { onEvidenceSelected: () => void }) {
  const { register, control, setValue } = useFormContext<TicketDraft>();
  const categoryId = useWatch({ control, name: 'categoryId' });
  const email = useWatch({ control, name: 'approverEmail' }) || '';
  const approvalMethod = useWatch({ control, name: 'approvalMethod' });
  const [open, setOpen] = useState(false);
  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories });
  let category = categories.data?.find((c) => c.id === categoryId);
  const seen = new Set<string>();
  while (category?.approvalPolicy === 'INHERIT' && category.parentId && !seen.has(category.id)) {
    seen.add(category.id);
    category = categories.data?.find((c) => c.id === category?.parentId);
  }
  const matches = useQuery({
    queryKey: ['approval-search', email],
    queryFn: async () => {
      const response = await fetch(`/api/v1/public/approvers?search=${encodeURIComponent(email)}`);
      if (!response.ok) throw new Error('ค้นหาผู้อนุมัติไม่สำเร็จ');
      return response.json() as Promise<{ id: string; fullName: string; email: string }[]>;
    }, enabled: category?.approvalPolicy === 'REQUIRED' && approvalMethod !== 'EVIDENCE' && email.trim().length >= 2,
  });
  useEffect(() => {
    setValue('approverEmail', '');
    setValue('approvalMethod', '');
    setOpen(false);
  }, [categoryId, setValue]);
  if (category?.approvalPolicy !== 'REQUIRED') return null;
  const exact = matches.data?.find((m) => m.email.toLowerCase() === email.toLowerCase());
  return <section className="form-fields" style={{ padding: 18, border: '1px solid #b8d9ed', borderRadius: 12, background: '#f4faff' }}>
    <h3>ต้องได้รับอนุมัติจากหัวหน้างาน</h3>
    <label style={{ display: 'grid', gap: 8 }}>อีเมลหัวหน้างาน<input type="text" style={{ width: '100%', padding: '12px 14px', border: '1px solid #cbdbe7', borderRadius: 10, background: approvalMethod === 'EVIDENCE' ? '#edf1f5' : '#fff', cursor: approvalMethod === 'EVIDENCE' ? 'not-allowed' : 'text', font: 'inherit' }} placeholder="กรอกอีเมลล์" autoComplete="off" required={approvalMethod !== 'EVIDENCE'} {...register('approverEmail')} disabled={approvalMethod === 'EVIDENCE'} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }} onChange={(e) => { setValue('approverEmail', e.target.value); setOpen(true); }} /></label>
    {open && email.trim().length >= 2 && !!matches.data?.some((m) => !category.approverId || m.id === category.approverId) && <div role="listbox" aria-label="หัวหน้างาน" style={{ background: 'white', borderRadius: 10, padding: 8, boxShadow: '0 4px 16px #17354f20' }}>{matches.data.filter((m) => !category.approverId || m.id === category.approverId).map((m) => <button role="option" aria-selected={exact?.id === m.id} type="button" key={m.id} style={{ display: 'block', padding: 12, width: '100%', textAlign: 'left' }} onMouseDown={(e) => e.preventDefault()} onClick={() => { setValue('approverEmail', m.email); setOpen(false); }}><strong style={{ display: 'block' }}>{m.fullName}</strong><small>{m.email}</small></button>)}</div>}
    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
      <input type="checkbox" style={{ width: 18, height: 18, accentColor: '#087bae' }} checked={approvalMethod === 'EVIDENCE'} onChange={(event) => {
        setValue('approvalMethod', event.target.checked ? 'EVIDENCE' : '', { shouldDirty: true });
        setOpen(false);
        if (event.target.checked) onEvidenceSelected();
      }} /> มีการยืนยันแล้ว
    </label>
  </section>;
}
