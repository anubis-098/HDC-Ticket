import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CircleCheck,
  Clock3,
  Inbox,
  ListTodo,
  PauseCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PriorityBadge } from '@/components/PriorityBadge';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { dashboard, dashboardBreakdown, dashboardTrend, me } from '@/features/it/api';
import { OnlineAccounts } from '@/features/it/AccountProfile';
import { StatusTrendChart } from '@/features/it/StatusTrendChart';
import { DashboardBreakdownCharts } from '@/features/it/DashboardBreakdownCharts';
import ItTeamChat from '@/features/it/ItTeamChat';
import { StatusBadge } from '@/features/it/StatusBadge';
import { statusItems, type TrendPeriod } from '@/features/it/types';

const icons = [Inbox, ListTodo, PauseCircle, CircleCheck, Clock3];

export default function ItDashboardPage() {
  const identity = useQuery({ queryKey: ['it-me'], queryFn: me });
  const [period, setPeriod] = useState<TrendPeriod>('week');
  const data = useQuery({
    queryKey: ['it', 'dashboard'],
    queryFn: dashboard,
    refetchInterval: 60_000,
  });
  const trend = useQuery({
    queryKey: ['it', 'dashboard-trend', period],
    queryFn: () => dashboardTrend(period),
    refetchInterval: 60_000,
  });
  const breakdown = useQuery({
    queryKey: ['it', 'dashboard-breakdown'],
    queryFn: dashboardBreakdown,
    refetchInterval: 60_000,
  });
  return (
    <>
      <div className="it-page-head">
        <div>
          <span className="it-overline">OVERVIEW</span>
          <h1>Dashboard</h1>
          <p>
            {identity.data?.user.role === 'DEPARTMENT'
              ? 'งานแจ้งปัญหาของแผนกคุณ'
              : 'ภาพรวมงานแจ้งปัญหาของทีม IT'}
          </p>
        </div>
        <OnlineAccounts currentUser={identity.data?.user} />
      </div>
      {data.isError && (
        <p role="alert" className="it-form-error">
          โหลดข้อมูลไม่สำเร็จ{' '}
          <button onClick={() => void data.refetch()}>ลองอีกครั้ง</button>
        </p>
      )}
      {trend.isError && (
        <p role="alert" className="it-form-error">
          โหลดแนวโน้มไม่สำเร็จ{' '}
          <button onClick={() => void trend.refetch()}>ลองอีกครั้ง</button>
        </p>
      )}
      <div
        className={`it-dashboard-layout ${identity.data?.user.role === 'DEPARTMENT' ? 'department-dashboard' : ''}`}
      >
        <div className="it-dashboard-main">
          <div className="it-status-grid">
            {statusItems.map((item, index) => {
              const Icon = icons[index];
              return (
                <Link
                  key={item.key}
                  to={`/it/tickets?status=${item.key}`}
                  className="it-status-link"
                >
                  <Card
                    className={`it-stat-card accent-${item.key.toLowerCase()}`}
                  >
                    <CardHeader>
                      <span className="it-stat-label">{item.label}</span>
                      <span className="it-stat-icon">
                        <Icon size={17} />
                      </span>
                    </CardHeader>
                    <CardContent>
                      <strong>
                        {data.data?.counts[item.key] ??
                          (data.isPending ? '—' : 0)}
                      </strong>
                      <small>{item.detail}</small>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
          <StatusTrendChart
            period={period}
            onPeriodChange={setPeriod}
            points={trend.data?.points ?? []}
            loading={trend.isPending}
          />
          {breakdown.isError && <p role="alert" className="it-form-error">โหลดสัดส่วนข้อมูลไม่สำเร็จ <button onClick={() => void breakdown.refetch()}>ลองอีกครั้ง</button></p>}
          <DashboardBreakdownCharts
            departments={breakdown.data?.departments ?? []}
            categories={breakdown.data?.categories ?? []}
            loading={breakdown.isPending}
          />
          <Card className="it-recent">
            <CardHeader className="it-section-heading">
              <div>
                <CardTitle>รายการล่าสุด</CardTitle>
                <p>งานที่พนักงานแจ้งเข้ามาล่าสุด</p>
              </div>
              <Link className="it-text-link" to="/it/tickets">
                รายการทั้งหมด <ArrowRight size={17} />
              </Link>
            </CardHeader>
            <CardContent>
              {data.isPending ? (
                <p className="it-empty">กำลังโหลดงาน…</p>
              ) : !data.data?.recent.length ? (
                <p className="it-empty">ยังไม่มีงานแจ้งปัญหา</p>
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <TableHead>หมายเลข</TableHead>
                      <TableHead>หัวข้อ</TableHead>
                      <TableHead>หน่วยงาน</TableHead>
                      <TableHead>ความสำคัญ</TableHead>
                      <TableHead>สถานะ</TableHead>
                      <TableHead>วันที่แจ้ง</TableHead>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.recent.map((ticket) => (
                      <tr key={ticket.id}>
                        <TableCell>
                          <Link
                            className="it-ticket-link"
                            to={`/it/tickets/${ticket.id}`}
                          >
                            {ticket.ticketNumber}
                          </Link>
                        </TableCell>
                        <TableCell>{ticket.title}</TableCell>
                        <TableCell>
                          {ticket.department.businessUnit.name}
                        </TableCell>
                        <TableCell>
                          <PriorityBadge priority={ticket.priority} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={ticket.status} />
                        </TableCell>
                        <TableCell>
                          {new Date(ticket.createdAt).toLocaleString('th-TH', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </TableCell>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
        {identity.data?.user.role !== 'DEPARTMENT' && (
          <aside className="it-dashboard-side">
            <ItTeamChat />
          </aside>
        )}
      </div>
    </>
  );
}
