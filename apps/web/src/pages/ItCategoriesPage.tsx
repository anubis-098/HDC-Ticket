import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  FolderTree,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { me, request } from '@/features/it/api';
import type { ItUser } from '@/features/it/types';

type Category = {
  id: string;
  key: string;
  name: string;
  parentId: string | null;
  isActive: boolean;
  sortOrder: number;
  approvalPolicy: string;
  approvalMethod: string;
  approvalInstructions: string;
  approverId: string | null;
  _count: { tickets: number };
};
type CategoryRow = Category & { depth: number };

function categoryRows(items: Category[], showArchived: boolean): CategoryRow[] {
  const visible = items.filter((item) => showArchived || item.isActive);
  const rows: CategoryRow[] = [];
  const seen = new Set<string>();
  function walk(parentId: string | null, depth: number) {
    visible
      .filter((item) => item.parentId === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .forEach((item) => {
        if (seen.has(item.id)) return;
        seen.add(item.id);
        rows.push({ ...item, depth });
        walk(item.id, depth + 1);
      });
  }
  walk(null, 0);
  for (const item of visible)
    if (!seen.has(item.id)) {
      rows.push({ ...item, depth: 0 });
      walk(item.id, 1);
    }
  return rows;
}

export default function ItCategoriesPage() {
  const client = useQueryClient();
  const identity = useQuery({ queryKey: ['it-me'], queryFn: me });
  const readOnly = identity.data?.user.role === 'MANAGER';
  const allowed = identity.data?.user.role === 'ADMIN' || readOnly;
  const categories = useQuery({
    queryKey: ['it', 'categories'],
    queryFn: () => request<Category[]>('/categories'),
    enabled: allowed,
  });
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [approvalPolicy, setApprovalPolicy] = useState('INHERIT');
  const [approvalMethod, setApprovalMethod] = useState('EITHER');
  const [approvalInstructions, setApprovalInstructions] = useState('');
  const [approverId, setApproverId] = useState('');
  const accounts = useQuery({ queryKey: ['it', 'approval-accounts'], queryFn: () => request<ItUser[]>('/accounts'), enabled: allowed });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const items = categories.data ?? [];
  const rows = categoryRows(items, showArchived);

  function start(category?: Category, child = false) {
    if (readOnly) return;
    setApproverId(child ? '' : category?.approverId ?? '');
    setApprovalPolicy(child ? 'INHERIT' : category?.approvalPolicy ?? 'INHERIT');
    setApprovalMethod(child ? 'EITHER' : category?.approvalMethod ?? 'EITHER');
    setApprovalInstructions(child ? '' : category?.approvalInstructions ?? '');
    setEditing(child ? null : (category?.id ?? null));
    setName(child ? '' : (category?.name ?? ''));
    setParentId(child ? (category?.id ?? '') : (category?.parentId ?? ''));
    setSortOrder(
      child
        ? items.filter((item) => item.parentId === category?.id).length
        : (category?.sortOrder ??
            items.filter((item) => item.parentId === null).length),
    );
    setNotice('');
    setOpen(true);
  }

  async function refresh() {
    await client.invalidateQueries({ queryKey: ['it', 'categories'] });
    await client.invalidateQueries({ queryKey: ['categories'] });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      await request(editing ? `/categories/${editing}` : '/categories', {
        method: 'POST',
        body: JSON.stringify({ name, parentId: parentId || null, sortOrder, approvalPolicy, approvalMethod, approvalInstructions, approverId: approverId || null }),
      });
      await refresh();
      setOpen(false);
      setNotice('บันทึกหัวข้อเรียบร้อยแล้ว');
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(category: Category) {
    if (readOnly) return;
    if (
      category.isActive &&
      !window.confirm(
        `ลบหัวข้อ “${category.name}” และซ่อนหัวข้อย่อยทั้งหมดจากหน้าแจ้งปัญหา? Ticket เดิมยังคงอยู่`,
      )
    )
      return;
    setBusy(true);
    setNotice('');
    try {
      await request(
        `/categories/${category.id}/${category.isActive ? 'archive' : 'restore'}`,
        { method: 'POST', body: '{}' },
      );
      await refresh();
      setNotice(
        category.isActive
          ? 'ลบหัวข้อจากรายการแจ้งปัญหาแล้ว'
          : 'เปิดใช้หัวข้อแล้ว',
      );
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const descendants = new Set<string>();
  if (editing) {
    descendants.add(editing);
    let previous = -1;
    while (previous !== descendants.size) {
      previous = descendants.size;
      for (const item of items)
        if (item.parentId && descendants.has(item.parentId))
          descendants.add(item.id);
    }
  }

  if (!allowed) return <p>หน้านี้สำหรับ Administrator เท่านั้น</p>;
  return (
    <div className="category-admin-page">
      <div className="it-page-head">
        <div>
          <span className="it-overline">TICKET SETTINGS</span>
          <h1>หัวข้อแจ้งปัญหา</h1>
          <p>จัดโครงสร้างหัวข้อที่พนักงานเลือกในขั้น 05 และแสดงในขั้น 06</p>
        </div>
        <Button disabled={readOnly} onClick={() => start()}>
          <Plus size={17} /> สร้างหัวข้อ
        </Button>
      </div>
      {notice && (
        <p role="status" className="account-notice">
          {notice}
        </p>
      )}
      <div className="category-admin-layout">
        <section className="category-admin-list">
          <div className="category-admin-toolbar">
            <div>
              <FolderTree size={18} />
              <strong>
                {items.filter((item) => item.isActive).length} หัวข้อที่ใช้งาน
              </strong>
            </div>
            <label>
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />{' '}
              แสดงที่ลบแล้ว
            </label>
          </div>
          {categories.isPending ? (
            <p className="it-empty">กำลังโหลดหัวข้อ…</p>
          ) : categories.isError ? (
            <p role="alert" className="it-empty">
              โหลดหัวข้อไม่สำเร็จ{' '}
              <button onClick={() => void categories.refetch()}>
                ลองอีกครั้ง
              </button>
            </p>
          ) : (
            rows.map((category) => (
              <div
                className={`category-admin-row ${category.isActive ? '' : 'archived'}`}
                key={category.id}
                style={{ paddingLeft: `${14 + category.depth * 22}px` }}
              >
                <span className="category-admin-branch">
                  {category.depth ? (
                    <ChevronRight size={15} />
                  ) : (
                    <FolderTree size={16} />
                  )}
                </span>
                <div className="category-admin-name">
                  <strong>{category.name}</strong>
                  <small>
                    {category.isActive
                      ? `${category._count.tickets} Ticket`
                      : 'ลบแล้ว · ประวัติยังอยู่'}
                  </small>
                </div>
                <span className="category-admin-order">
                  #{category.sortOrder}
                </span>
                <div className="category-admin-actions">
                  {category.isActive && (
                    <button
                      type="button"
                      title="เพิ่มหัวข้อย่อย"
                      onClick={() => start(category, true)}
                      disabled={busy}
                    >
                      <Plus size={17} />
                    </button>
                  )}
                  <button
                    type="button"
                    title="แก้ไข"
                    onClick={() => start(category)}
                    disabled={busy}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    title={category.isActive ? 'ลบหัวข้อ' : 'เปิดใช้อีกครั้ง'}
                    onClick={() => void changeStatus(category)}
                    disabled={busy}
                  >
                    {category.isActive ? (
                      <Trash2 size={16} />
                    ) : (
                      <RotateCcw size={16} />
                    )}
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
        <aside className="category-admin-guide">
          <h2>การจัดการหัวข้อ</h2>
          <p>
            สร้างหัวข้อหลักหรือหัวข้อย่อยได้หลายระดับ
            พนักงานต้องเลือกถึงรายการสุดท้ายก่อนส่ง Ticket
          </p>
          <p>
            การลบจะซ่อนหัวข้อและหัวข้อย่อยจากหน้าแจ้งปัญหา โดยเก็บ Ticket
            ที่เคยเลือกไว้เป็นประวัติ
          </p>
        </aside>
      </div>
      {open && (
        <div
          className="category-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            className="category-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
          >
            <header>
              <h2 id="category-modal-title">
                {editing ? 'แก้ไขหัวข้อ' : 'สร้างหัวข้อ'}
              </h2>
              <button
                type="button"
                aria-label="ปิด"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </header>
            <form onSubmit={(event) => void save(event)}>
              {notice && <p role="alert" className="it-form-error">{notice}</p>}
              <label>
                ชื่อหัวข้อ
                <input
                  autoFocus
                  required
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="เช่น เครื่องพิมพ์ Label"
                />
              </label>
              <label>
                หัวข้อหลัก
                <select
                  value={parentId}
                  onChange={(event) => setParentId(event.target.value)}
                >
                  <option value="">— หัวข้อหลักระดับบนสุด —</option>
                  {categoryRows(
                    items.filter(
                      (item) => item.isActive && !descendants.has(item.id),
                    ),
                    false,
                  ).map((item) => (
                    <option key={item.id} value={item.id}>
                      {'— '.repeat(item.depth)}
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ลำดับแสดงผล
                <input
                  type="number"
                  min={0}
                  max={10000}
                  required
                  value={sortOrder}
                  onChange={(event) => setSortOrder(Number(event.target.value))}
                />
              </label>
              <fieldset disabled={busy}>
                <legend>การอนุมัติจากหัวหน้างาน</legend>
                <label>เงื่อนไข
                  <select value={approvalPolicy} onChange={(event) => setApprovalPolicy(event.target.value)}>
                    <option value="INHERIT">ใช้ค่าจากหมวดแม่</option>
                    <option value="NONE">ไม่ต้องอนุมัติ</option>
                    <option value="REQUIRED">ต้องอนุมัติ</option>
                  </select>
                </label>
                {approvalPolicy === 'REQUIRED' && <>
                  <label>ผู้อนุมัติจาก Account
                    <select value={approverId} onChange={(e) => setApproverId(e.target.value)}><option value="">ให้ผู้แจ้งเลือกหัวหน้างาน</option>{accounts.data?.filter((u) => u.role === 'MANAGER' && u.isActive && u.email).map((u) => <option key={u.id} value={u.id}>{u.fullName} · {u.email}</option>)}</select>
                  </label>
                  <label>วิธีอนุมัติ
                    <select value={approvalMethod} onChange={(event) => setApprovalMethod(event.target.value)}>
                      <option value="EITHER">ผ่านระบบหรือแนบหลักฐาน</option>
                      <option value="SYSTEM">ผ่านระบบเท่านั้น</option>
                      <option value="EVIDENCE">แนบหลักฐานให้ IT ตรวจสอบ</option>
                    </select>
                  </label>
                  <label>คำแนะนำสำหรับผู้แจ้ง
                    <textarea maxLength={1000} value={approvalInstructions} onChange={(event) => setApprovalInstructions(event.target.value)} />
                  </label>
                </>}
              </fieldset>
              <footer>
                <span>ใช้กับ Ticket ใหม่ โดย Ticket เดิมเก็บเงื่อนไข ณ เวลาส่ง</span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  ยกเลิก
                </Button>
                <Button disabled={busy || !name.trim()}>
                  {editing ? 'บันทึกการแก้ไข' : 'สร้างหัวข้อ'}
                </Button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
