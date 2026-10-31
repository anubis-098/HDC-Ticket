import { useChatNotifications } from '@/features/it/useChatNotifications';
import { ChatSoundButton } from '@/features/chat/ChatView';
import { useEffect, useRef } from 'react';
import { playChatSound } from '@/features/chat/sound';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutDashboard, ListTodo, LogOut, Tags, Users } from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { heartbeat, ItApiError, logout, me, request } from '@/features/it/api';
import type { ApprovalItem } from '@/pages/ItApprovalsPage';
import AccountProfile from '@/features/it/AccountProfile';
import { roleLabel } from '@/features/it/types';
import '@/features/it/accounts.css';

export default function ItLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const identity = useQuery({
    queryKey: ['it-me'],
    queryFn: me,
    retry: false,
    staleTime: 60_000,
  });
  const manager = identity.data?.user.role === 'MANAGER';
  const notifications = useChatNotifications(manager ? undefined : identity.data?.user.id);
  const approvals = useQuery({ queryKey: ['it', 'approvals'], queryFn: () => request<ApprovalItem[]>('/approvals'), enabled: !!identity.data && identity.data.user.role !== 'DEPARTMENT', refetchInterval: 5000 });
  const approvalCount = (approvals.data ?? []).filter((t) => ['PENDING', 'EVIDENCE_PENDING', 'NEEDS_INFO'].includes(t.approvalStatus)).length;
  const previousApprovals = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!manager || !approvals.data) { previousApprovals.current = null; return; }
    const pending = new Set(approvals.data.filter((t) => ['PENDING', 'NEEDS_INFO'].includes(t.approvalStatus)).map((t) => t.id));
    if (previousApprovals.current && [...pending].some((id) => !previousApprovals.current!.has(id))) playChatSound();
    previousApprovals.current = pending;
  }, [manager, approvals.data]);
  useEffect(() => {
    if (!identity.data) return;
    const ping = () => {
      if (document.visibilityState === 'visible')
        void heartbeat().catch(() => undefined);
    };
    ping();
    const interval = window.setInterval(ping, 30_000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', ping);
    };
  }, [identity.data]);
  useEffect(() => {
    if (identity.error instanceof ItApiError && identity.error.status === 401)
      navigate('/it/login', { replace: true });
  }, [identity.error, navigate]);
  async function signOut() {
    await logout().catch(() => undefined);
    queryClient.removeQueries({ queryKey: ['it-me'] });
    queryClient.removeQueries({ queryKey: ['it'] });
    navigate('/it/login', { replace: true });
  }
  if (identity.isPending)
    return <div className="it-loading">กำลังตรวจสอบสิทธิ์…</div>;
  if (identity.isError)
    return (
      <div className="it-loading" role="alert">
        เชื่อมต่อระบบเจ้าหน้าที่ไม่ได้ กรุณาลองใหม่
      </div>
    );
  return (
    <div className="it-shell">
      <aside className="it-sidebar">
        <Link className="it-brand" to="/it/dashboard">
          <img src="/brand/cj-logistics.svg" alt="CJ Logistics" />
          <span>Help desk</span>
        </Link>
        <div className="it-nav-caption">WORKSPACE</div>
        <nav aria-label="เมนูเจ้าหน้าที่ IT">
          {identity.data.user.role !== 'DEPARTMENT' && <NavLink to="/it/approvals" className={({ isActive }) => `it-nav-link${isActive ? ' active' : ''}`}><ListTodo size={19} /> Approve{approvalCount > 0 && <span className="task-unread-badge">{approvalCount > 99 ? '99+' : approvalCount}</span>}</NavLink>}
          <NavLink
            to="/it/dashboard"
            className={({ isActive }) =>
              `it-nav-link${isActive ? ' active' : ''}`
            }
          >
            <LayoutDashboard size={19} /> Dashboard
          </NavLink>
          <NavLink
            to="/it/tickets"
            className={({ isActive }) =>
              `it-nav-link${isActive ? ' active' : ''}`
            }
          >
            <ListTodo size={19} /> Task
            {notifications.unreadCount > 0 && <span className="task-unread-badge" role="status" aria-label={`ข้อความที่ยังไม่อ่าน ${notifications.unreadCount} ข้อความ`}>{notifications.unreadCount > 99 ? '99+' : notifications.unreadCount}</span>}
          </NavLink>
          {['ADMIN', 'MANAGER'].includes(identity.data.user.role) && (
            <NavLink
              to="/it/accounts"
              className={({ isActive }) =>
                `it-nav-link${isActive ? ' active' : ''}`
              }
            >
              <Users size={19} /> Account
            </NavLink>
          )}
          {['ADMIN', 'MANAGER'].includes(identity.data.user.role) && (
            <NavLink
              to="/it/categories"
              className={({ isActive }) =>
                `it-nav-link${isActive ? ' active' : ''}`
              }
            >
              <Tags size={19} /> หัวข้อแจ้งปัญหา
            </NavLink>
          )}
        </nav>
        <div className="it-sidebar-foot">
          <span>{identity.data.user.fullName}</span>
          <small>{roleLabel[identity.data.user.role]}</small>
          <Button variant="ghost" onClick={() => void signOut()}>
            <LogOut size={17} /> ออกจากระบบ
          </Button>
        </div>
      </aside>
      <div className="it-main">
        <header className="it-topbar">
          <span>IT Help desk</span>
          <div className="it-topbar-actions"><ChatSoundButton /><AccountProfile user={identity.data.user} /></div>
        </header>
        <main id="main-content" className="it-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
