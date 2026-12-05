import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, MessageCircle, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { staff, ticketDepartments, tickets } from '@/features/it/api';
import { StatusBadge } from '@/features/it/StatusBadge';
import { statusItems, type ItTicket } from '@/features/it/types';
import { CopyTicketButton } from '@/features/it/CopyTicketButton';

function SuccessTime({ ticket }: { ticket: ItTicket }) {
  const succeededAt = ticket.succeededAt ??
    (ticket.status === 'SUCCESS' ? ticket.resolvedAt : null);
  if (!succeededAt) return '—';
  const elapsedMinutes = Math.floor((Date.parse(succeededAt) - Date.parse(ticket.createdAt)) / 60_000);
  return (
    <>
      <time dateTime={succeededAt}>
        {new Date(succeededAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}
      </time>
      {elapsedMinutes >= 0 && (
        <small className="it-table-date">
          {elapsedMinutes === 0 ? 'ใช้เวลาไม่ถึง 1 นาที' : `ใช้เวลา ${elapsedMinutes.toLocaleString('th-TH')} นาที`}
        </small>
      )}
    </>
  );
}

export default function ItTicketsPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const search = params.get('search') ?? '';
  const page = Number(params.get('page') ?? 1) || 1;
  const sort = params.get('sort') ?? 'newest';
  const departmentId = params.get('departmentId') ?? '';
  const assigneeId = params.get('assigneeId') ?? '';
  const exportQuery = new URLSearchParams({ status, search, sort, departmentId, assigneeId });
  const [input, setInput] = useState(search);
  const staffList = useQuery({ queryKey: ['it', 'staff'], queryFn: staff });
  const departmentList = useQuery({ queryKey: ['it', 'ticket-departments'], queryFn: ticketDepartments });
  const data = useQuery({
    queryKey: ['it', 'tickets', status, search, page, sort, departmentId, assigneeId],
    queryFn: () => tickets(status, search, page, { sort, departmentId, assigneeId }),
    refetchInterval: 15_000,
  });
  function setFilter(nextStatus: string, nextSearch = search, nextPage = 1) {
    const updated = new URLSearchParams(params);
    if (nextStatus) updated.set('status', nextStatus); else updated.delete('status');
    if (nextSearch) updated.set('search', nextSearch); else updated.delete('search');
    updated.set('page', String(nextPage));
    setParams(updated);
  }
  function setExtraFilter(key: string, value: string) {
    const updated = new URLSearchParams(params);
    if (value) updated.set(key, value); else updated.delete(key);
    updated.set('page', '1');
    setParams(updated);
  }
  return (
    <>
      <div className="it-page-head">
        <div>
          <span className="it-overline">WORK QUEUE</span>
          <h1>Task</h1>
          <p>ค้นหาและจัดการงานแจ้งปัญหาทั้งหมด</p>
        </div>
        <Button asChild variant="outline">
          <a href={`/api/v1/it/tickets/export.csv?${exportQuery}`} download title="ส่งออกทุก Ticket ที่ตรงกับตัวกรอง">
            <Download size={17} aria-hidden="true" /> ดาวน์โหลด CSV
          </a>
        </Button>
      </div>
      <Card>
        <CardContent className="it-task-content">
          <div className="it-task-toolbar">
            <div className="it-filter-tabs" role="group" aria-label="กรองสถานะ">
              <button
                className={!status ? 'active' : ''}
                onClick={() => setFilter('')}
              >
                ทั้งหมด
              </button>
              {statusItems.map((item) => (
                <button
                  key={item.key}
                  className={status === item.key ? 'active' : ''}
                  onClick={() => setFilter(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <form
              className="it-search"
              onSubmit={(event) => {
                event.preventDefault();
                setFilter(status, input.trim());
              }}
            >
              <Input
                aria-label="ค้นหา Task"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="ค้นหาเลข Ticket, หัวข้อ, ชื่อ…"
                maxLength={120}
              />
              <Button type="submit" variant="outline">
                <Search size={17} /> ค้นหา
              </Button>
            </form>
          </div>
          <div className="it-ticket-filters" aria-label="ตัวกรองเพิ่มเติม">
            <label>เรียงตาม<select aria-label="เรียงตามวันที่" value={sort} onChange={(event) => setExtraFilter('sort', event.target.value)}><option value="newest">ล่าสุดก่อน</option><option value="oldest">เก่าสุดก่อน</option></select></label>
            <label>แผนก<select aria-label="กรองแผนก" value={departmentId} onChange={(event) => setExtraFilter('departmentId', event.target.value)}><option value="">ทุกแผนก</option>{departmentList.data?.map((department) => <option key={department.id} value={department.id}>{department.name} · {department.businessUnit.site.name} / {department.businessUnit.name}</option>)}</select></label>
            <label>ผู้รับผิดชอบ<select aria-label="กรองผู้รับผิดชอบ" value={assigneeId} onChange={(event) => setExtraFilter('assigneeId', event.target.value)}><option value="">ทุกคน</option><option value="unassigned">ยังไม่มีผู้รับผิดชอบ</option>{staffList.data?.map((user) => <option key={user.id} value={user.id}>{user.fullName}</option>)}</select></label>
          </div>
          {data.isError ? (
            <p role="alert" className="it-empty">
              โหลดรายการไม่ได้{' '}
              <button onClick={() => void data.refetch()}>ลองอีกครั้ง</button>
            </p>
          ) : data.isPending ? (
            <p className="it-empty">กำลังโหลดงาน…</p>
          ) : !data.data.items.length ? (
            <p className="it-empty">ไม่พบงานในรายการนี้</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <TableHead>หมายเลข</TableHead>
                  <TableHead>เรื่องที่แจ้ง</TableHead>
                  <TableHead>ผู้แจ้ง</TableHead>
                  <TableHead>แผนก</TableHead>
                  <TableHead>ผู้รับผิดชอบ</TableHead>
                  <TableHead>เวลาสำเร็จ</TableHead>
                  <TableHead>สถานะ</TableHead>
                </tr>
              </thead>
              <tbody>
                {data.data.items.map((ticket) => (
                  <tr key={ticket.id} data-status={ticket.status} className={`ticket-list-row${(ticket.unreadMessageCount ?? 0) > 0 ? ' it-ticket-unread' : ''}`}>
                    <TableCell>
                      <Link
                        className="it-ticket-link"
                        to={`/it/tickets/${ticket.id}`}
                      >
                        {ticket.ticketNumber}
                      </Link>
                      <CopyTicketButton ticket={ticket} />
                      {(ticket.unreadMessageCount ?? 0) > 0 && (
                        <span className="ticket-message-alert" title={`${ticket.unreadMessageCount} ข้อความใหม่ที่ยังไม่ได้อ่าน`}>
                          <MessageCircle size={14} aria-hidden="true" />
                          New Message <b>{ticket.unreadMessageCount}</b>
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link to={`/it/tickets/${ticket.id}`}>
                        {ticket.title}
                      </Link>
                      <small className="it-table-date">
                        {new Date(ticket.createdAt).toLocaleString('th-TH', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </small>
                    </TableCell>
                    <TableCell>{ticket.requesterName}</TableCell>
                    <TableCell>{ticket.department.name}</TableCell>
                    <TableCell>{ticket.assignee?.fullName ?? '—'}</TableCell>
                    <TableCell>
                      <SuccessTime ticket={ticket} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={ticket.status} />
                    </TableCell>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {data.data && (
            <div className="it-pagination">
              <span>
                ทั้งหมด {data.data.total} งาน · หน้า {page} จาก{' '}
                {Math.max(1, Math.ceil(data.data.total / data.data.pageSize))}
              </span>
              <div>
                <Button
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setFilter(status, search, page - 1)}
                >
                  ก่อนหน้า
                </Button>
                <Button
                  variant="outline"
                  disabled={page * data.data.pageSize >= data.data.total}
                  onClick={() => setFilter(status, search, page + 1)}
                >
                  ถัดไป
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
