import { BadRequestException } from '@nestjs/common';

export interface TicketInput {
  approverEmail: string;
  approvalMethod: string;
  employeeId: string;
  siteId: string;
  businessUnitId: string;
  departmentId: string;
  categoryId: string;
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string;
  title: string;
  description: string;
  priority: string;
  location: string;
  website: string;
}

export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateTicketInput(body: unknown): TicketInput {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('ข้อมูลไม่ถูกต้อง');
  const input = body as Record<string, unknown>;
  const limits: Record<keyof TicketInput, number> = {
    approverEmail: 254,
    approvalMethod: 20,
    employeeId: 8,
    siteId: 36,
    businessUnitId: 36,
    departmentId: 36,
    categoryId: 36,
    requesterName: 120,
    requesterPhone: 40,
    requesterEmail: 254,
    title: 160,
    description: 5000,
    priority: 6,
    location: 200,
    website: 0,
  };
  const fields: Record<string, string> = {};
  if (Object.keys(input).some((key) => !Object.hasOwn(limits, key)))
    throw new BadRequestException('มีข้อมูลที่ระบบไม่รองรับ');
  const result = {} as TicketInput;
  for (const key of Object.keys(limits) as (keyof TicketInput)[]) {
    const value = input[key] ?? (key === 'priority' ? 'MEDIUM' : '');
    if (typeof value !== 'string') {
      fields[key] = 'กรุณากรอกข้อมูลเป็นข้อความ';
      result[key] = '';
      continue;
    }
    result[key] = value.trim();
    if (result[key].length > limits[key])
      fields[key] = `กรุณากรอกไม่เกิน ${limits[key]} ตัวอักษร`;
  }
  result.employeeId = result.employeeId.toUpperCase();
  if (!['HIGH', 'MEDIUM', 'LOW'].includes(result.priority))
    fields.priority = 'กรุณาเลือกลำดับความสำคัญ High, Medium หรือ Low';
  if (!/^[A-Z0-9]{8}$/.test(result.employeeId))
    fields.employeeId =
      'กรุณากรอกรหัสพนักงานเป็นตัวอักษรอังกฤษหรือตัวเลข 8 ตัว';
  for (const key of [
    'siteId',
    'businessUnitId',
    'departmentId',
    'categoryId',
  ] as const) {
    if (!uuidPattern.test(result[key])) fields[key] = 'กรุณาเลือกข้อมูล';
  }
  for (const key of [
    'requesterName',
    'requesterPhone',
    'description',
  ] as const) {
    if (!result[key]) fields[key] = 'กรุณากรอกข้อมูลนี้';
  }
  if (
    result.requesterPhone &&
    (!/^[\d+() .#-]+$/.test(result.requesterPhone) ||
      result.requesterPhone.replace(/\D/g, '').length < 3)
  )
    fields.requesterPhone = 'กรุณากรอกเบอร์โทรหรือเบอร์ภายในอย่างน้อย 3 หลัก';
  if (
    result.requesterEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.requesterEmail)
  )
    fields.requesterEmail = 'กรุณาตรวจสอบรูปแบบอีเมล';
  if (result.website) throw new BadRequestException('ไม่สามารถส่งข้อมูลได้');
  if (Object.keys(fields).length)
    throw new BadRequestException({ message: 'กรุณาตรวจสอบข้อมูล', fields });
  return result;
}
