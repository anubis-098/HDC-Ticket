import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { request } from './api';

type TicketMailPolicy = {
  unclaimedEnabled: boolean;
  unclaimedMinutes: number;
  approvalEnabled: boolean;
  approvalMinutes: number;
  approvedEnabled: boolean;
  approvedMinutes: number;
};

const settingsKey = ['it', 'settings', 'ticket-mail'];
const rules = [
  { id: 'unclaimed', label: 'แจ้ง IT เมื่องานยังไม่มีคนรับ', hint: 'นับจากเวลาที่งานพร้อมให้รับ หากต้องอนุมัติ จะเริ่มนับหลังอนุมัติ', minimum: 1 },
  { id: 'approval', label: 'แจ้งหัวหน้าเมื่องานรออนุมัติ', hint: 'นับจากเวลาเปิด Ticket', minimum: 0 },
  { id: 'approved', label: 'แจ้ง IT เมื่องานอนุมัติแล้ว', hint: 'นับจากเวลาที่อนุมัติ', minimum: 0 },
] as const;

export function TicketMailSettings() {
  const client = useQueryClient();
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () => request<TicketMailPolicy>('/settings/ticket-mail'),
    retry: false,
  });
  const save = useMutation({
    mutationFn: (body: TicketMailPolicy) => request<TicketMailPolicy>('/settings/ticket-mail', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (data) => client.setQueryData(settingsKey, data),
  });

  return <Card>
    <CardHeader>
      <CardTitle><MailCheck size={20} aria-hidden="true" /> อีเมลแจ้งเตือน Ticket</CardTitle>
      <p>เปิดหรือปิดการส่งแยกตามเหตุการณ์ ระบบตรวจงานที่ถึงกำหนดทุกนาที</p>
    </CardHeader>
    <CardContent>
      {settings.isPending ? <p>กำลังโหลดการตั้งค่า…</p>
        : settings.isError ? <p role="alert">อ่านการตั้งค่าอีเมลแจ้งเตือนไม่สำเร็จ <button onClick={() => void settings.refetch()}>ลองอีกครั้ง</button></p>
        : <form className="it-settings-mail-form" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          save.mutate({
            unclaimedEnabled: fields.has('unclaimedEnabled'), unclaimedMinutes: Number(fields.get('unclaimedMinutes')),
            approvalEnabled: fields.has('approvalEnabled'), approvalMinutes: Number(fields.get('approvalMinutes')),
            approvedEnabled: fields.has('approvedEnabled'), approvedMinutes: Number(fields.get('approvedMinutes')),
          });
        }}>
          {rules.map(({ id, label, hint, minimum }) => (
            <fieldset className="it-settings-mail-rule" key={id} disabled={save.isPending}>
              <legend>{label}</legend>
              <label className="it-settings-mail-toggle">
                <input type="checkbox" name={`${id}Enabled`} defaultChecked={settings.data[`${id}Enabled`]} /> เปิดส่งอีเมล
              </label>
              <label>ส่งหลังผ่านไป (นาที)
                <input type="number" name={`${id}Minutes`} min={minimum} max={10080} step={1} required
                  defaultValue={settings.data[`${id}Minutes`]} aria-label={`จำนวนนาทีสำหรับ${label}`} />
              </label>
              <p className="it-settings-note">{hint}{minimum === 0 ? ' · ใส่ 0 เพื่อส่งในรอบตรวจถัดไป' : ''}</p>
            </fieldset>
          ))}
          <div><Button disabled={save.isPending}>{save.isPending ? 'กำลังบันทึก…' : 'บันทึกเงื่อนไขอีเมล'}</Button></div>
          {save.isSuccess && <p role="status" className="it-settings-result" data-ok="true">บันทึกเงื่อนไขอีเมลแล้ว</p>}
          {save.isError && <p role="alert" className="it-settings-result">{save.error.message}</p>}
        </form>}
    </CardContent>
  </Card>;
}
