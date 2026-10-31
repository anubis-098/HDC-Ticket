import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getSites, getBusinessUnits, getDepartments } from '@/features/ticket-wizard/api/ticketWizard.api';

export function DepartmentPicker({ onChoose }: { onChoose: (id: string) => void }) {
  const [site, setSite] = useState('');
  const [unit, setUnit] = useState('');
  const [department, setDepartment] = useState('');
  const sites = useQuery({ queryKey: ['sites'], queryFn: getSites });
  const units = useQuery({ queryKey: ['business-units', site], queryFn: () => getBusinessUnits(site), enabled: Boolean(site) });
  const departments = useQuery({ queryKey: ['departments', unit], queryFn: () => getDepartments(unit), enabled: Boolean(unit) });
  const failed = sites.isError || (Boolean(site) && units.isError) || (Boolean(unit) && departments.isError);
  return (
    <section className="tracking-picker">
      <span className="tracking-icon"><Building2 size={24} /></span>
      <h2>เลือกแผนกที่ต้องการติดตาม</h2>
      <p>ดูสถานะงาน รายละเอียด และพูดคุยกับทีม IT ใน Ticket ของแผนกที่เลือก</p>
      <form onSubmit={(event) => { event.preventDefault(); if (department) onChoose(department); }}>
        <label>พื้นที่
          <select value={site} onChange={(event) => { setSite(event.target.value); setUnit(''); setDepartment(''); }} required>
            <option value="">{sites.isPending ? 'กำลังโหลด…' : 'เลือกพื้นที่'}</option>
            {sites.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>หน่วยงาน
          <select value={unit} disabled={!site || units.isPending} onChange={(event) => { setUnit(event.target.value); setDepartment(''); }} required>
            <option value="">เลือกหน่วยงาน</option>
            {units.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>แผนก
          <select value={department} disabled={!unit || departments.isPending} onChange={(event) => setDepartment(event.target.value)} required>
            <option value="">{departments.isPending ? 'กำลังโหลด…' : 'เลือกแผนก'}</option>
            {departments.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {failed && <p role="alert">โหลดข้อมูลไม่สำเร็จ <button type="button" onClick={() => { void sites.refetch(); if (site) void units.refetch(); if (unit) void departments.refetch(); }}>ลองอีกครั้ง</button></p>}
        <Button type="submit" disabled={!department || Boolean(failed)}>ดูงานของแผนก <ArrowRight size={17} /></Button>
      </form>
    </section>
  );
}
