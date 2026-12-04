import { usePublicLanguage } from '@/app/public-language';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getSites, getBusinessUnits, getDepartments } from '@/features/ticket-wizard/api/ticketWizard.api';

export function DepartmentPicker({ onChoose }: { onChoose: (id: string) => void }) {
  const { t } = usePublicLanguage();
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
      <h2>{t("เลือกแผนกที่ต้องการติดตาม", "Select a department to track")}</h2>
      <p>{t("ดูสถานะงาน รายละเอียด และพูดคุยกับทีม IT ใน Ticket ของแผนกที่เลือก", "View ticket status and details, and chat with IT for the selected department.")}</p>
      <form onSubmit={(event) => { event.preventDefault(); if (department) onChoose(department); }}>
        <label>{t("พื้นที่", "Site")}
          <select value={site} onChange={(event) => { setSite(event.target.value); setUnit(''); setDepartment(''); }} required>
            <option value="">{sites.isPending ? t('กำลังโหลด…', "Loading…") : t('เลือกพื้นที่', "Select a site")}</option>
            {sites.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>{t("หน่วยงาน", "Business unit")}
          <select value={unit} disabled={!site || units.isPending} onChange={(event) => { setUnit(event.target.value); setDepartment(''); }} required>
            <option value="">{t("เลือกหน่วยงาน", "Select a business unit")}</option>
            {units.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>{t("แผนก", "Department")}
          <select value={department} disabled={!unit || departments.isPending} onChange={(event) => setDepartment(event.target.value)} required>
            <option value="">{departments.isPending ? t('กำลังโหลด…', "Loading…") : t('เลือกแผนก', "Select a department")}</option>
            {departments.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {failed && <p role="alert">{t("โหลดข้อมูลไม่สำเร็จ", "Could not load data")} <button type="button" onClick={() => { void sites.refetch(); if (site) void units.refetch(); if (unit) void departments.refetch(); }}>{t("ลองอีกครั้ง", "Try again")}</button></p>}
        <Button type="submit" disabled={!department || Boolean(failed)}>{t("ดูงานของแผนก", "View department tickets")} <ArrowRight size={17} /></Button>
      </form>
    </section>
  );
}
