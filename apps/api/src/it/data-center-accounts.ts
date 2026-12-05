import { readFile } from 'node:fs/promises';
import { HttpException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { ItRole } from '@prisma/client';

export type CentralAccount = {
  id: string;
  username: string;
  fullName: string;
  employeeId: string | null;
  email: string | null;
  role: ItRole;
  isActive: boolean;
  departmentId: string | null;
  revision: number;
};

export function centralAccountFields({ username, fullName, employeeId, email, role, isActive, departmentId }: CentralAccount) {
  return { username, fullName, employeeId, email, role, isActive, departmentId };
}

export const centrallyManaged = () => Boolean(process.env.HDC_DATA_CENTER_URL || process.env.HDC_TICKET_ACCOUNT_KEY_FILE);
export const accountManagementMessage = "จัดการบัญชีที่ HDC Data Center";

export async function centralAccounts<T>(endpoint = '', body?: Record<string, unknown>): Promise<T> {
  try {
    const url = process.env.HDC_DATA_CENTER_URL;
    const keyFile = process.env.HDC_TICKET_ACCOUNT_KEY_FILE;
    if (!url || !keyFile) throw new Error('Data Center configuration is incomplete');
    const key = (await readFile(keyFile, 'utf8')).trim();
    if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid Data Center credential');
    const response = await fetch(url.replace(/\/$/, '') + '/api/identity/ticket-accounts' + endpoint, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + key, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (body && (endpoint === '' || endpoint.endsWith('/department'))) {
      const action = endpoint === '' ? 'สร้างบัญชี' : 'กำหนดแผนก';
      if ([403, 409, 422].includes(response.status)) {
        const result = await response.json() as { detail?: string };
        throw new HttpException(result.detail ?? `${action}ใน HDC Data Center ไม่สำเร็จ`, response.status);
      }
      if (response.status === 404 || response.status === 405)
        throw new ServiceUnavailableException(`กรุณาอัปเดต HDC Data Center ให้รองรับการ${action}จาก Ticket`);
    }
    if ((endpoint === '/login' && response.status === 401) || response.status === 404) {
      throw new UnauthorizedException("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือบัญชีหมดสิทธิ์");
    }
    if (response.status === 429) throw new HttpException("ลองเข้าสู่ระบบอีกครั้งในภายหลัง", 429);
    if (!response.ok) throw new Error('Data Center request failed');
    return await response.json() as T;
  } catch (error) {
    if (error instanceof HttpException) throw error;
    throw new ServiceUnavailableException("เชื่อมต่อระบบบัญชีกลางไม่ได้");
  }
}
