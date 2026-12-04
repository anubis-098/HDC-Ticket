import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { departmentRadarColor, departmentRadarData, type DepartmentRadarEntry } from './department-radar-data';

type Props = {
  departments: DepartmentRadarEntry[];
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
  const { axes, maximum } = departmentRadarData(departments);
  return (
    <div className="it-breakdown-grid">
      <Card className="it-breakdown-card">
        <CardHeader className="it-breakdown-head">
          <div><CardTitle>สัดส่วนตามแผนก</CardTitle><p>6 แผนกที่มี Ticket สูงสุด · % ของ Ticket ทั้งหมด</p></div>
        </CardHeader>
        <CardContent className="it-breakdown-content">
          {loading ? <div className="it-breakdown-empty">กำลังโหลดข้อมูล…</div> : (
            <div className="it-breakdown-radar">
              <ResponsiveContainer width="100%" height={270}>
                <RadarChart data={axes} outerRadius="65%" margin={{ top: 12, right: 20, bottom: 8, left: 20 }}>
                  <PolarGrid stroke="#dce7f2" />
                  <PolarAngleAxis dataKey="name" tick={{ fill: '#49647d', fontSize: 11 }}
                    tickFormatter={(name: string) => name.length > 20 ? name.slice(0, 19) + '...' : name} />
                  <PolarRadiusAxis domain={[0, maximum]} tickCount={5} tick={false} axisLine={false} />
                  <Tooltip formatter={(value, _name, item) => [
                    item.payload.count ? Number(value).toLocaleString('th-TH', { maximumFractionDigits: 1 }) + '%' : '-',
                    item.payload.count ? item.payload.count + ' Tickets' : 'Tickets',
                  ]} contentStyle={tooltipStyle} />
                  <Radar dataKey="percent" stroke={departmentRadarColor} strokeWidth={2.5}
                    fill={departmentRadarColor} fillOpacity={0.15}
                    dot={departments.length > 0} isAnimationActive={false} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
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
