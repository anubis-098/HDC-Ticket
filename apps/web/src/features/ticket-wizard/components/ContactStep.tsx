import { FormField } from './FormField';
import { useEffect, useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { TicketDraft } from '../types';

export function ContactStep() {
  const { control, getValues, setValue, clearErrors } =
    useFormContext<TicketDraft>();
  const employeeId = useWatch({ control, name: 'employeeId' });
  const previousId = useRef(employeeId);
  const [status, setStatus] = useState('');
  useEffect(() => {
    const fields = [
      'requesterName',
      'requesterPhone',
      'requesterEmail',
    ] as const;
    if (previousId.current === employeeId) return;
    previousId.current = employeeId;
    for (const field of fields) setValue(field, '');
    clearErrors([...fields]);
    setStatus('');
    if (!/^[A-Za-z0-9]{8}$/.test(employeeId)) return;
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(async () => {
      setStatus('กำลังค้นหาข้อมูลผู้ติดต่อ…');
      const before = fields.map((field) => getValues(field));
      try {
        const response = await fetch('/api/v1/public/contacts/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ employeeId: employeeId.toUpperCase() }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Lookup failed');
        const { contact } = (await response.json()) as {
          contact: { name: string; phone: string; email: string | null } | null;
        };
        if (!active) return;
        if (contact) {
          const values = [contact.name, contact.phone, contact.email ?? ''];
          fields.forEach((field, index) => {
            if (getValues(field) === before[index]) {
              setValue(field, values[index]);
              clearErrors(field);
            }
          });
          setStatus('เติมข้อมูลผู้ติดต่อแล้ว กรุณาตรวจสอบก่อนดำเนินการต่อ');
        } else setStatus('ยังไม่มีข้อมูลรหัสนี้ กรุณากรอกข้อมูลผู้ติดต่อ');
      } catch {
        if (active)
          setStatus('ค้นหาข้อมูลไม่ได้ กรุณากรอกข้อมูลผู้ติดต่อด้วยตนเอง');
      }
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [employeeId, getValues, setValue, clearErrors]);
  return (
    <div className="form-fields">
      <FormField
        name="employeeId"
        label="รหัสพนักงาน"
        maxLength={8}
        autoComplete="off"
        placeholder="TH000000"
        hint="ตัวอักษรอังกฤษหรือตัวเลข 8 ตัว ระบบจะจำข้อมูลเมื่อส่งแจ้งปัญหาสำเร็จ"
      />
      <p className="contact-lookup-status" role="status">
        {status}
      </p>
      <FormField
        name="requesterName"
        label="ชื่อ–นามสกุล"
        maxLength={120}
        autoComplete="name"
        placeholder="ชื่อผู้ที่เจ้าหน้าที่สามารถติดต่อได้"
      />
      <FormField
        name="requesterPhone"
        label="เบอร์โทรหรือเบอร์ภายใน"
        maxLength={40}
        autoComplete="tel"
        type="tel"
        hint="เช่น 0812345678 หรือเบอร์ภายใน 1234"
      />
      <FormField
        name="requesterEmail"
        label="อีเมล"
        maxLength={254}
        autoComplete="email"
        type="email"
        optional
      />
    </div>
  );
}
