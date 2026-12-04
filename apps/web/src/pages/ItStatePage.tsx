import { useQuery } from '@tanstack/react-query';
import { Activity, Award, CheckCircle2, ClipboardList, MapPin } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { taskState } from '@/features/it/api';
import { StatusBadge } from '@/features/it/StatusBadge';
import { statusItems } from '@/features/it/types';
import './it-state.css';

const formatCount = new Intl.NumberFormat('th-TH').format;

export default function ItStatePage() {
  const state = useQuery({
    queryKey: ['it', 'state'],
    queryFn: taskState,
    refetchInterval: 15_000,
  });
  const totals = state.data?.reduce(
    (total, { assignedTotal, counts, ranking }) => ({
      assigned: total.assigned + assignedTotal,
      active: total.active + counts.IN_PROGRESS + counts.PENDING,
      success: total.success + ranking.reduce((sum, person) => sum + person.successCount, 0),
    }),
    { assigned: 0, active: 0, success: 0 },
  );
  const highestSuccessCount = Math.max(1, ...(state.data ?? []).map(({ ranking }) => ranking[0]?.successCount ?? 0));

  return (
    <div className="it-state-page">
      <header className="it-state-overview">
        <div className="it-state-intro">
          <h1>State</h1>
          <p>สรุปงานและอันดับทีม IT แยกตามพื้นที่ CDC และ HDC</p>
        </div>
        {totals && (
          <dl className="it-state-totals">
            <div>
              <dt><ClipboardList size={16} aria-hidden="true" /> มีผู้รับผิดชอบ</dt>
              <dd>{formatCount(totals.assigned)}</dd>
            </div>
            <div>
              <dt><Activity size={16} aria-hidden="true" /> กำลังทำหรือรอดำเนินการ</dt>
              <dd>{formatCount(totals.active)}</dd>
            </div>
            <div>
              <dt><CheckCircle2 size={16} aria-hidden="true" /> งานสำเร็จในอันดับ</dt>
              <dd>{formatCount(totals.success)}</dd>
            </div>
          </dl>
        )}
      </header>
      {state.isPending && <p className="it-empty" role="status">กำลังโหลดข้อมูล…</p>}
      {state.isError && (
        <p className="it-empty" role="alert">
          โหลดข้อมูล State ไม่สำเร็จ <button onClick={() => void state.refetch()}>ลองอีกครั้ง</button>
        </p>
      )}
      <div className="it-state-grid">
        {state.data?.map(({ site, counts, assignedTotal, ranking }) => (
          <Card key={site} className="it-state-card" data-site={site}>
            <CardHeader className="it-state-heading">
              <div className="it-state-location">
                <span className="it-state-location-icon"><MapPin size={21} aria-hidden="true" /></span>
                <CardTitle>{site}</CardTitle>
              </div>
              <span className="it-state-site-total"><strong>{formatCount(assignedTotal)}</strong> งานที่รับแล้ว</span>
            </CardHeader>
            <CardContent className="it-state-content">
              <dl className="it-state-counts">
                {statusItems.map(({ key }) => (
                  <div key={key} data-status={key}>
                    <dt><StatusBadge status={key} /></dt>
                    <dd>{formatCount(counts[key])}</dd>
                  </div>
                ))}
              </dl>
              <div className="it-state-ranking-title">
                <span><Award size={21} aria-hidden="true" /></span>
                <div>
                  <h2>อันดับงานสำเร็จ</h2>
                  <p>นับตามผู้รับผิดชอบ รวมงานที่ปิดหลัง Success</p>
                </div>
              </div>
              {ranking.length ? (
                <Table className="it-state-table" aria-label={`อันดับงานสำเร็จ ${site}`}>
                  <thead><tr>
                    <TableHead>อันดับ</TableHead>
                    <TableHead>เจ้าหน้าที่ IT</TableHead>
                    <TableHead className="it-state-score">Success</TableHead>
                  </tr></thead>
                  <tbody>
                    {ranking.map((person) => (
                      <tr key={person.id}>
                        <TableCell>
                          <span className="it-state-rank" data-leading={person.rank === 1}>{person.rank}</span>
                        </TableCell>
                        <TableCell className="it-state-name">
                          <span>{person.fullName}</span>
                          <progress
                            className="it-state-progress"
                            value={person.successCount}
                            max={highestSuccessCount}
                            aria-hidden="true"
                          />
                        </TableCell>
                        <TableCell className="it-state-score">{formatCount(person.successCount)} งาน</TableCell>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : <p className="it-state-empty">ยังไม่มีงานที่เข้าสู่ Success</p>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
