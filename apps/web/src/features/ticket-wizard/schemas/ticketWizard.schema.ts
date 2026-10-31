import { z } from 'zod';

export const ticketWizardSchema = z.object({
  approverEmail: z.string().trim().max(254).default(''),
  approvalMethod: z.string().max(20).default(''),
  employeeId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9]{8}$/,
      'กรุณากรอกรหัสพนักงานเป็นตัวอักษรอังกฤษหรือตัวเลข 8 ตัว',
    ),
  siteId: z.uuid('กรุณาเลือกพื้นที่ปฏิบัติงาน'),
  businessUnitId: z.uuid('กรุณาเลือกหน่วยงาน'),
  departmentId: z.uuid('กรุณาเลือกแผนก'),
  categoryId: z.uuid('กรุณาเลือกประเภทปัญหา'),
  requesterName: z
    .string()
    .trim()
    .min(1, 'กรุณากรอกชื่อผู้ติดต่อ')
    .max(120, 'ชื่อยาวเกิน 120 ตัวอักษร'),
  requesterPhone: z
    .string()
    .trim()
    .min(1, 'กรุณากรอกเบอร์โทรหรือเบอร์ภายใน')
    .max(40)
    .refine(
      (v) => /^[\d+() .#-]+$/.test(v) && v.replace(/\D/g, '').length >= 3,
      'กรุณากรอกเบอร์โทรหรือเบอร์ภายในอย่างน้อย 3 หลัก',
    ),
  requesterEmail: z
    .string()
    .trim()
    .max(254, 'อีเมลยาวเกิน 254 ตัวอักษร')
    .refine(
      (value) => !value || z.email().safeParse(value).success,
      'กรุณาตรวจสอบอีเมล',
    ),
  title: z.string().trim().max(160, 'หัวข้อยาวเกิน 160 ตัวอักษร'),
  description: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุปัญหาที่พบ')
    .max(5000, 'รายละเอียดไม่เกิน 5,000 ตัวอักษร'),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW'], 'กรุณาเลือกลำดับความสำคัญ'),
  location: z.string().trim().max(200, 'สถานที่ไม่เกิน 200 ตัวอักษร'),
  website: z.literal(''),
});
