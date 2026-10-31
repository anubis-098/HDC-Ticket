import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type Props = {
  departments: { name: string; count: number; percent: number; unit: string }[];
  categories: { name: string; count: number }[];
  loading: boolean;
};

const tooltipStyle = {
  borderRadius: 9,
  border: '1px solid #e5eaf0',
  boxShadow: '0 8px 24px #0d254012',
  fontFamily: 'Sarabun, sans-serif',
  fontSize: 12,
};

export function DashboardBreakdownCharts({ departments, categories, loading }: Props) {
  return (
    <div className="it-breakdown-grid">
      <Card className="it-breakdown-card">
        <CardHeader className="it-breakdown-head">
          <div><CardTitle>สัดส่วนตามแผนก</CardTitle><p>เปอร์เซ็นต์ของงานทั้งหมด · เส้นแสดงสัดส่วนงาน</p></div>
        </CardHeader>
        <CardContent className="it-breakdown-content">
          {loading ? <div className="it-breakdown-empty">กำลังโหลดข้อมูล…</div> : departments.length ? (
            <div className="it-breakdown-radar">
              <ResponsiveContainer width="100%" height={270}>
                <RadarChart data={departments} outerRadius="68%" margin={{ top: 12, right: 20, bottom: 8, left: 20 }}>
                  <PolarGrid stroke="#e7edf3" />
                  <PolarAngleAxis dataKey="name" tick={{ fill: '#647487', fontSize: 11 }} />
                  <Tooltip formatter={(value, _name, item) => [`${Number(value).toLocaleString('th-TH')}% · ${item.payload.count} งาน`, 'สัดส่วน']} labelFormatter={(_label, payload) => payload?.[0]?.payload?.unit || ''} contentStyle={tooltipStyle} />
                  <Radar name="สัดส่วนงาน" dataKey="percent" stroke="#c8102e" strokeWidth={2.5} fill="none" isAnimationActive />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="it-breakdown-empty">ยังไม่มีข้อมูลงาน</div>}
        </CardContent>
      </Card>
      <Card className="it-breakdown-card">
        <CardHeader className="it-breakdown-head">
          <div><CardTitle>ปัญหาตามหมวดหมู่</CardTitle><p>จำนวน Ticket ที่แจ้งในแต่ละหัวข้อ</p></div>
        </CardHeader>
        <CardContent className="it-breakdown-content">
          {loading ? <div className="it-breakdown-empty">กำลังโหลดข้อมูล…</div> : categories.length ? (
            <div className="it-breakdown-bars">
              <ResponsiveContainer width="100%" height={Math.max(245, categories.length * 35)}>
                <BarChart data={categories} layout="vertical" margin={{ top: 3, right: 30, bottom: 3, left: 5 }}>
                  <CartesianGrid horizontal={false} stroke="#e8edf3" strokeDasharray="3 5" />
                  <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#8390a1', fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={140} axisLine={false} tickLine={false} interval={0} tick={{ fill: '#647487', fontSize: 10 }} tickFormatter={(value: string) => value.length > 25 ? `${value.slice(0, 24)}…` : value} />
                  <Tooltip formatter={(value) => [`${Number(value).toLocaleString('th-TH')} งาน`, 'จำนวน']} contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="จำนวนงาน" fill="#0788c5" radius={[0, 5, 5, 0]} maxBarSize={17}>
                    <LabelList dataKey="count" position="right" formatter={(value) => Number(value).toLocaleString('th-TH')} fill="#40566c" fontSize={11} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="it-breakdown-empty">ยังไม่มีข้อมูลงาน</div>}
        </CardContent>
      </Card>
    </div>
  );
}
