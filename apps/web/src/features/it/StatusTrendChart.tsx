import { useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { statusItems, statusLabel, type ItStatus, type TrendPeriod, type TrendPoint } from './types';
import { trendColors as colors } from './trend-colors';

const clock = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
const hourLength = 3_600_000;
const dayLength = 24 * hourLength;

function startOfCurrentHour(now = Date.now()) {
  return Math.floor(now / hourLength) * hourLength;
}

function shortDate(value: number, period: TrendPeriod, detailed = false) {
  if (period === 'day' && !detailed) return clock.format(value);
  return new Intl.DateTimeFormat('th-TH', period === 'day'
    ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }
    : { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }).format(value);
}

export function StatusTrendChart({ period, onPeriodChange, points, loading }: {
  period: TrendPeriod;
  onPeriodChange: (period: TrendPeriod) => void;
  points: TrendPoint[];
  loading: boolean;
}) {
  const [currentHour, setCurrentHour] = useState(startOfCurrentHour);
  useEffect(() => {
    let timer: number;
    function updateHour() {
      const now = Date.now();
      const hour = startOfCurrentHour(now);
      setCurrentHour(hour);
      timer = window.setTimeout(updateHour, hour + hourLength - now);
    }
    updateHour();
    return () => window.clearTimeout(timer);
  }, []);

  const total = points.reduce((sum, point) => sum + statusItems.reduce((day, item) => day + point[item.key], 0), 0);
  const series = points.map((point) => ({
    ...point,
    time: Date.parse(period === 'day' ? `${point.date}+07:00` : `${point.date}T00:00:00+07:00`),
  }));
  const ticks = series
    .filter((_, index) => period !== 'day' || index % 2 === 0 || index === series.length - 1)
    .map(({ time }) => time);
  const start = series[0]?.time;
  const end = (series.at(-1)?.time ?? 0) + (period === 'day' ? hourLength : dayLength);
  const showCurrentHour = series.length > 0 && currentHour >= start && currentHour < end;
  return <Card className="it-trend-card">
    <CardHeader className="it-trend-head">
      <div><CardTitle>แนวโน้มสถานะงาน</CardTitle><p>{period === 'day' ? 'จำนวนงานรายชั่วโมง · วันนี้ 00:00–23:00 (เวลาไทย)' : 'จำนวนงานที่เข้าสู่แต่ละสถานะต่อวัน · เวลาไทย'}</p></div>
      <div className="it-range-switch" role="group" aria-label="ช่วงเวลากราฟ">
        <button type="button" aria-pressed={period === 'day'} onClick={() => onPeriodChange('day')}>1 วัน</button>
        <button type="button" aria-pressed={period === 'week'} onClick={() => onPeriodChange('week')}>7 วัน</button>
        <button type="button" aria-pressed={period === 'month'} onClick={() => onPeriodChange('month')}>30 วัน</button>
      </div>
    </CardHeader>
    <CardContent className="it-trend-content">
      <div className="it-chart-meta"><span>{period === 'day' ? 'วันนี้ · 00:00–23:00' : period === 'week' ? 'สัปดาห์ล่าสุด' : 'เดือนล่าสุด'}</span><strong>{total.toLocaleString('th-TH')} <small>การเปลี่ยนสถานะ</small></strong></div>
      <div className="it-chart-plot" role="group" aria-label={`กราฟแนวโน้มงาน ${period === 'day' ? 'วันนี้ตั้งแต่ 00:00 ถึง 23:00' : period === 'week' ? '7 วัน' : '30 วัน'} รวม ${total} การเปลี่ยนสถานะ`}>
        {loading ? <div className="it-chart-loading">กำลังโหลดแนวโน้ม…</div> : <ResponsiveContainer width="100%" height={210}>
          <LineChart data={series} margin={{ top: 8, right: 10, left: -22, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e8edf3" strokeDasharray="3 5" />
            <XAxis dataKey="time" type="number" scale="linear" domain={series.length ? [start, end] : [0, 1]} ticks={ticks} interval={period === 'day' ? 0 : 'preserveStartEnd'} axisLine={false} tickLine={false} minTickGap={0} tick={{ fill: '#8390a1', fontSize: 11 }} tickFormatter={(value) => shortDate(Number(value), period)} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#8390a1', fontSize: 11 }} />
            <Tooltip cursor={{ stroke: '#9aa8b8', strokeDasharray: '4 4' }} labelFormatter={(label) => shortDate(Number(label), period, true)} formatter={(value, name) => [Number(value).toLocaleString('th-TH'), statusLabel(name as ItStatus)]} contentStyle={{ borderRadius: 10, border: '1px solid #e5eaf0', boxShadow: '0 8px 24px #0d254012', fontFamily: 'Sarabun, sans-serif', fontSize: 12 }} />
            {showCurrentHour && <ReferenceLine x={currentHour} stroke="#475569" strokeWidth={1.5} strokeDasharray="5 4"
              label={{ value: `ชั่วโมงนี้ ${clock.format(currentHour)}`, position: currentHour < (start + end) / 2 ? 'insideTopRight' : 'insideTopLeft', fill: '#334155', fontSize: 11 }} />}
            {statusItems.map(({ key }) => <Line key={key} type="monotone" dataKey={key} name={key} stroke={colors[key]} strokeWidth={2.4} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} isAnimationActive />)}
          </LineChart>
        </ResponsiveContainer>}
      </div>
      <div className="it-chart-legend">{statusItems.map(({ key, label }) => <span key={key}><i style={{ backgroundColor: colors[key] }} />{label}</span>)}</div>
    </CardContent>
  </Card>;
}
