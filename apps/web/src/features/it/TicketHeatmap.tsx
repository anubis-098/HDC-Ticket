import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ticketHeatmap } from './api';
import { heatmapLevel, heatmapRanges } from './ticket-heatmap-scale';
import './ticket-heatmap.css';

const weekdays = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
const monthLabel = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayLabel = new Intl.DateTimeFormat('th-TH', { dateStyle: 'full', timeZone: 'UTC' });
const number = new Intl.NumberFormat('th-TH');

function bangkokDate() {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function TicketHeatmap() {
  const today = bangkokDate();
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [selected, setSelected] = useState<string>();
  const query = useQuery({
    queryKey: ['it', 'ticket-heatmap', month],
    queryFn: () => ticketHeatmap(month),
    refetchInterval: month === currentMonth ? 60_000 : false,
  });
  const firstDay = new Date(`${month}-01T00:00:00Z`);
  const blankDays = (firstDay.getUTCDay() + 6) % 7;
  const days = query.data?.days ?? [];
  const selectedDay = days.find(({ date }) => date === selected);
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = days.reduce<(typeof days)[number] | undefined>(
    (highest, day) => day.count > (highest?.count ?? 0) ? day : highest,
    undefined,
  );

  function moveMonth(offset: number) {
    firstDay.setUTCMonth(firstDay.getUTCMonth() + offset);
    setMonth(firstDay.toISOString().slice(0, 7));
    setSelected(undefined);
  }

  return (
    <Card className="ticket-heatmap">
      <CardHeader className="ticket-heatmap-heading">
        <div>
          <CardTitle><CalendarDays size={19} aria-hidden="true" /> Ticket รายวัน</CardTitle>
          <p>จำนวน Ticket ที่เปิดในแต่ละวัน · เวลาไทย</p>
        </div>
        <div className="ticket-heatmap-controls">
          <Button type="button" variant="outline" className="min-h-9 w-9 p-0" aria-label="เดือนก่อนหน้า" disabled={month === '2000-01'} onClick={() => moveMonth(-1)}>
            <ChevronLeft size={17} aria-hidden="true" />
          </Button>
          <strong>{monthLabel.format(firstDay)}</strong>
          <Button type="button" variant="outline" className="min-h-9 w-9 p-0" aria-label="เดือนถัดไป" disabled={month >= currentMonth} onClick={() => moveMonth(1)}>
            <ChevronRight size={17} aria-hidden="true" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {query.isPending ? <p className="it-empty" role="status">กำลังโหลด Heatmap…</p>
          : query.isError ? <p className="it-empty" role="alert">โหลด Heatmap ไม่สำเร็จ <button onClick={() => void query.refetch()}>ลองอีกครั้ง</button></p>
          : (
            <div className="ticket-heatmap-body">
              <div>
                <div className="ticket-heatmap-calendar" aria-label={monthLabel.format(firstDay)}>
                  {weekdays.map((day) => <span key={day} className="ticket-heatmap-weekday" aria-hidden="true">{day}</span>)}
                  {Array.from({ length: blankDays }, (_, i) => <span key={i} aria-hidden="true" />)}
                  {days.map(({ date, count }) => {
                    const label = dayLabel.format(new Date(`${date}T00:00:00Z`));
                    const dayNumber = Number(date.slice(-2));
                    if (date > today) return <span key={date} className="ticket-heatmap-cell is-future" aria-label={label}>{dayNumber}</span>;
                    return (
                      <button
                        key={date}
                        type="button"
                        className="ticket-heatmap-cell"
                        data-level={heatmapLevel(count)}
                        aria-label={`${label} · ${number.format(count)} Ticket`}
                        title={`${label} · ${number.format(count)} Ticket`}
                        aria-pressed={selected === date}
                        onClick={() => setSelected(date)}
                      >{dayNumber}</button>
                    );
                  })}
                </div>
                <div className="ticket-heatmap-legend" aria-label="จำนวน Ticket ต่อวัน">
                  {heatmapRanges.map((range, index) => <span key={range}><i data-level={index} aria-hidden="true" />{range}</span>)}
                </div>
              </div>
              <dl className="ticket-heatmap-summary">
                <div><dt>Ticket เดือนนี้</dt><dd>{number.format(total)}</dd></div>
                <div><dt>สูงสุดในหนึ่งวัน</dt><dd>{number.format(peak?.count ?? 0)}</dd></div>
                {selectedDay && (
                  <div className="ticket-heatmap-selection" aria-live="polite">
                    <dt>{dayLabel.format(new Date(`${selectedDay.date}T00:00:00Z`))}</dt>
                    <dd>{number.format(selectedDay.count)} Ticket</dd>
                  </div>
                )}
              </dl>
            </div>
          )}
      </CardContent>
    </Card>
  );
}
