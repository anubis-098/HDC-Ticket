import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Info, Plus, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { request, me } from '@/features/it/api';
import { Avatar } from '@/features/it/AccountProfile';
import { type ItUser, roleLabel } from '@/features/it/types';
import { userSessionKey } from '@/features/tracking/user-api';

type Department = {
  id: string;
  name: string;
  businessUnit: { name: string; site: { name: string } };
};
const blank = {
  employeeId: '',
  username: '',
  fullName: '',
  email: '',
  departmentId: '',
  role: 'SUPPORT',
  password: '',
  isActive: true,
};
export default function ItAccountsPage() {
  const client = useQueryClient();
  const identity = useQuery({ queryKey: ['it-me'], queryFn: me });
  const central = identity.data?.centrallyManaged === true;
  const allowed = identity.data?.user.role === 'ADMIN' || identity.data?.user.role === 'MANAGER';
  const readOnly = central || identity.data?.user.role === 'MANAGER';
  const isAdmin = identity.data?.user.role === 'ADMIN';
  const createsUsersOnly = identity.data?.user.role === 'SUPPORT';
  const canCreate = isAdmin || createsUsersOnly;
  const users = useQuery({
    queryKey: ['it', 'accounts'],
    queryFn: () => request<ItUser[]>('/accounts'),
    enabled: allowed,
  });
  const departments = useQuery({
    queryKey: ['it', 'departments'],
    queryFn: () => request<Department[]>('/departments'),
    enabled: allowed || createsUsersOnly,
  });
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [resetId, setResetId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingEmailPreference, setSavingEmailPreference] = useState(false);
  const [savingDepartment, setSavingDepartment] = useState<string | null>(null);
  async function saveDepartment(event: React.FormEvent<HTMLFormElement>, account: ItUser) {
    event.preventDefault();
    if (!isAdmin || savingDepartment) return;
    const departmentId = new FormData(event.currentTarget).get('departmentId');
    if (typeof departmentId !== 'string' || !departmentId || departmentId === account.departmentId) return;
    setSavingDepartment(account.id);
    setMessage('');
    try {
      const result = await request<{ departmentId: string }>(`/accounts/${account.id}/department`, {
        method: 'POST',
        body: JSON.stringify({ departmentId }),
      });
      client.setQueryData<ItUser[]>(['it', 'accounts'], (accounts) =>
        accounts?.map((row) => row.id === account.id ? { ...row, ...result } : row),
      );
      void client.invalidateQueries({ queryKey: userSessionKey });
      setMessage('บันทึกแผนกแล้ว');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSavingDepartment(null);
    }
  }
  async function saveEmailPreference(id: string, enabled: boolean) {
    if (!isAdmin || savingEmailPreference) return;
    setSavingEmailPreference(true);
    setMessage('');
    try {
      const result = await request<{ emailNotifications: boolean }>(`/accounts/${id}/email-notifications`, {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      });
      client.setQueryData<ItUser[]>(['it', 'accounts'], (accounts) =>
        accounts?.map((account) => account.id === id ? { ...account, ...result } : account),
      );
      setMessage('บันทึกการแจ้งเตือนทางอีเมลแล้ว');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSavingEmailPreference(false);
    }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!canCreate || (editing && (!isAdmin || readOnly)) || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await request(editing ? `/accounts/${editing}` : '/accounts', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await client.invalidateQueries({ queryKey: ['it', 'accounts'] });
      setOpen(false);
      setForm(blank);
      setMessage('บันทึกบัญชีเรียบร้อย');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function reset(event: React.FormEvent) {
    event.preventDefault();
    if (readOnly) return;
    setBusy(true);
    try {
      await request(`/accounts/${resetId}/password`, {
        method: 'POST',
        body: JSON.stringify({ password: newPassword }),
      });
      setResetId('');
      setNewPassword('');
      setMessage('เปลี่ยนรหัสผ่านแล้ว ผู้ใช้ต้องเข้าสู่ระบบใหม่');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!allowed && !canCreate) return <p>คุณไม่มีสิทธิ์จัดการบัญชี</p>;
  return (
    <>
      <div className="it-page-head">
        <div>
          <span className="it-overline">ACCESS MANAGEMENT</span>
          <h1>Account</h1>
          <p>{createsUsersOnly ? 'สร้างบัญชี User สำหรับพนักงาน' : central ? 'บัญชีและแผนกจะบันทึกใน HDC Data Center แก้ไขข้อมูลบัญชีอื่นและรหัสผ่านได้ที่ Data Center' : 'จัดการบัญชีและสิทธิ์การใช้งาน'}</p>
        </div>
        {canCreate && <Button
          onClick={() => {
            setEditing(null);
            setForm(createsUsersOnly ? { ...blank, role: 'DEPARTMENT' } : blank);
            setOpen(true);
            setMessage('');
          }}
        >
          <Plus size={17} /> สร้าง Account
        </Button>}
      </div>
      <div className="account-role-guide">
        <ShieldCheck size={20} />
        <span>
          <b>Administrator</b> ควบคุมทั้งหมด
        </span>
        <span>
          <b>Super Admin</b> จัดการงาน ยกเว้นลบ/ปิด Task และรหัสผ่านผู้อื่น
        </span>
        <span>
          <b>User</b> ติดตามงานแผนกตนเอง
        </span>
      </div>
      {message && (
        <p role="status" className="account-notice">
          {message}
        </p>
      )}
      {users.isError && (
        <p role="alert">
          โหลดบัญชีไม่สำเร็จ{' '}
          <button onClick={() => void users.refetch()}>ลองใหม่</button>
        </p>
      )}
      {open && (
        <form className="account-form" onSubmit={save}>
          <h2>{editing ? 'แก้ไข Account' : 'สร้าง Account'}</h2>
          <div className="account-fields">
            <label>
              รหัสพนักงาน
              <input
                required={!central}
                pattern="[A-Za-z]{2}[0-9]{6}"
                maxLength={8}
                placeholder="TH000000"
                disabled={!!editing}
                value={form.employeeId}
                onChange={(e) =>
                  setForm({ ...form, employeeId: e.target.value.toUpperCase() })
                }
              />
            </label>
            <label>
              Username
              <input
                required
                minLength={3}
                maxLength={50}
                pattern="[A-Za-z0-9._-]{3,50}"
                placeholder="เช่น somchai.it"
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value.toLowerCase() })
                }
              />
              <small>ใช้สำหรับเข้าสู่ระบบ</small>
            </label>
            <label>
              ชื่อ
              <input
                required
                maxLength={120}
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </label>
            <label>
              อีเมล{' '}
              {!central && form.role !== 'MANAGER' && <span title="ไม่บังคับ">
                <Info
                  className="optional-info"
                  size={15}
                  aria-label="ไม่บังคับ"
                />
              </span>}
              <input
                type="email"
                required={central || form.role === 'MANAGER'}
                maxLength={254}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <label>
              แผนก
              <select
                required={!central || form.role === 'DEPARTMENT'}
                value={form.departmentId}
                onChange={(e) =>
                  setForm({ ...form, departmentId: e.target.value })
                }
              >
                <option value="">เลือกแผนก</option>
                {departments.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.businessUnit.site.name} / {d.businessUnit.name} /{' '}
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Role
              <select
                value={form.role}
                disabled={createsUsersOnly}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {Object.entries(roleLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {!editing && (
              <label>
                รหัสผ่านเริ่มต้น
                <input
                  required
                  type="password"
                  minLength={central ? 12 : 10}
                  maxLength={central ? 200 : 128}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                />
                <small>{central ? '12–200' : '10–128'} ตัวอักษร · เข้าสู่ระบบด้วย Username</small>
              </label>
            )}
            {editing && (
              <label>
                สถานะบัญชี
                <select
                  value={String(form.isActive)}
                  onChange={(e) =>
                    setForm({ ...form, isActive: e.target.value === 'true' })
                  }
                >
                  <option value="true">เปิดใช้งาน</option>
                  <option value="false">ปิดใช้งาน</option>
                </select>
              </label>
            )}
          </div>
          <div className="account-actions">
            <Button disabled={busy || departments.isPending}>บันทึก</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              ยกเลิก
            </Button>
          </div>
        </form>
      )}
      {resetId && (
        <form className="account-form" onSubmit={reset}>
          <h2>
            เปลี่ยนรหัสผ่าน:{' '}
            {users.data?.find((u) => u.id === resetId)?.fullName}
          </h2>
          <label>
            รหัสผ่านใหม่
            <input
              required
              type="password"
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <div className="account-actions">
            <Button disabled={busy}>ยืนยันเปลี่ยนรหัสผ่าน</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setResetId('');
                setNewPassword('');
              }}
            >
              ยกเลิก
            </Button>
          </div>
        </form>
      )}
      {allowed && <div className="account-table">
        <table>
          <thead>
            <tr>
              <th>บัญชี</th>
              <th>รหัสพนักงาน</th>
              <th>Username</th>
              <th>Role</th>
              <th>แผนก</th>
              <th>สถานะ</th>
              {!central && <th>จัดการ</th>}
              <th>แจ้งเตือนทางอีเมล</th>
            </tr>
          </thead>
          <tbody>
            {users.data?.map((u) => (
              <tr key={u.id}>
                <td>
                  <div className="account-person">
                    <Avatar user={u} />
                    <span>
                      {u.fullName}
                      <small>{u.email || '—'}</small>
                    </span>
                  </div>
                </td>
                <td>{u.employeeId || '—'}</td>
                <td>{u.username}</td>
                <td>{roleLabel[u.role]}</td>
                <td>
                  {isAdmin ? <form key={`${u.departmentId ?? ''}:${Boolean(departments.data)}`} className="account-department-form" onSubmit={(event) => void saveDepartment(event, u)}>
                    <select name="departmentId" aria-label={`แผนกของ ${u.fullName}`}
                      defaultValue={u.departmentId ?? ''} required disabled={!departments.data || Boolean(savingDepartment)}>
                      <option value="" disabled>เลือกแผนก</option>
                      {u.departmentId && !departments.data?.some((d) => d.id === u.departmentId) &&
                        <option value={u.departmentId} disabled>แผนกเดิมไม่พร้อมใช้งาน</option>}
                      {departments.data?.map((d) => (
                        <option key={d.id} value={d.id}>{d.businessUnit.site.name} · {d.businessUnit.name} · {d.name}</option>
                      ))}
                    </select>
                    <Button type="submit" variant="outline" disabled={!departments.data || Boolean(savingDepartment)}>
                      {savingDepartment === u.id ? 'กำลังบันทึก…' : 'บันทึก'}
                    </Button>
                  </form> : departments.data?.find((d) => d.id === u.departmentId)?.name ?? '—'}
                </td>
                <td>{u.isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}</td>
                {!central && <td>
                  <button
                    disabled={readOnly}
                    onClick={() => {
                      setEditing(u.id);
                      setForm({
                        ...blank,
                        ...u,
                        employeeId: u.employeeId || '',
                        username: u.username || '',
                        email: u.email || '',
                        departmentId: u.departmentId || '',
                        isActive: u.isActive !== false,
                      });
                      setOpen(true);
                    }}
                  >
                    แก้ไข
                  </button>
                  {u.id !== identity.data?.user.id && (
                    <button
                      disabled={readOnly}
                      onClick={() => {
                        setResetId(u.id);
                        setNewPassword('');
                      }}
                    >
                      รหัสผ่าน
                    </button>
                  )}
                </td>}
                <td>
                  <label className="account-email-notifications">
                    <input
                      type="checkbox"
                      aria-label={`แจ้งเตือนทางอีเมลให้ ${u.fullName}`}
                      checked={u.emailNotifications === true}
                      disabled={
                        !isAdmin || savingEmailPreference ||
                        (!u.emailNotifications && (!u.isActive || !u.email || !['ADMIN', 'SUPPORT'].includes(u.role)))
                      }
                      onChange={(event) => void saveEmailPreference(u.id, event.target.checked)}
                    />
                    {u.emailNotifications ? 'เปิด' : 'ปิด'}
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.isPending && <p>กำลังโหลด…</p>}
      </div>}
    </>
  );
}
