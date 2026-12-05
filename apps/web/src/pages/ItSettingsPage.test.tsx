import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import ItSettingsPage from './ItSettingsPage';
import { readSound } from '@/features/chat/sound-preferences';

const { request, previewSound } = vi.hoisted(() => ({ request: vi.fn(), previewSound: vi.fn() }));
vi.mock('@/features/it/api', () => ({ request, me: vi.fn() }));
vi.mock('@/features/chat/sound', () => ({ previewSound }));

it('saves notification sounds separately and verifies the configured SMTP relay', async () => {
  previewSound.mockResolvedValue(undefined);
  const policy = { unclaimedEnabled: true, unclaimedMinutes: 10, approvalEnabled: true, approvalMinutes: 0, approvedEnabled: true, approvedMinutes: 0 };
  request.mockImplementation(async (path: string, init?: RequestInit) => path.endsWith('/ticket-mail')
    ? init?.body ? JSON.parse(String(init.body)) : policy
    : path.endsWith('/verify')
    ? { ok: true, code: 'CONNECTED' }
    : path.endsWith('/test-email') ? { ok: true, code: 'ACCEPTED' }
    : { active: false, configured: true, host: 'relay.example.com', port: 25, sender: 'helpdesk@example.com', allowedHosts: ['relay.example.com'], allowedPorts: [25] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['it-me'], { user: { role: 'ADMIN' } });
  try {
    render(<QueryClientProvider client={client}><MemoryRouter><ItSettingsPage /></MemoryRouter></QueryClientProvider>);
    fireEvent.change(screen.getByLabelText('Ticket ใหม่'), { target: { value: 'bell' } });
    expect(readSound('ticket')).toBe('classic');
    expect(readSound('chat')).toBe('classic');
    fireEvent.click(screen.getByRole('button', { name: 'ลองฟังเสียงTicket ใหม่' }));
    expect(previewSound).toHaveBeenCalledWith('bell');
    expect(readSound('ticket')).toBe('classic');
    fireEvent.click(screen.getByRole('button', { name: 'บันทึกเสียงแจ้งเตือน' }));
    expect(readSound('ticket')).toBe('bell');
    fireEvent.change(await screen.findByLabelText('อีเมลผู้ส่ง'), { target: { value: 'alerts@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'บันทึกการตั้งค่า' }));
    expect(await screen.findByText('บันทึกการตั้งค่า SMTP แล้ว')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/settings/smtp', {
      method: 'PUT',
      body: JSON.stringify({ host: 'relay.example.com', port: 25, sender: 'alerts@example.com', active: false }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'ทดสอบการเชื่อมต่อ' }));
    expect(await screen.findByText(/เชื่อมต่อ SMTP สำเร็จ/)).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/settings/smtp/verify', { method: 'POST', body: '{}' });
    fireEvent.change(screen.getByLabelText('อีเมลผู้รับทดสอบ'), { target: { value: 'tester@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'ส่งอีเมลทดสอบ' }));
    expect(await screen.findByText(/SMTP relay รับอีเมลทดสอบแล้ว/)).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/settings/smtp/test-email', {
      method: 'POST', body: JSON.stringify({ recipient: 'tester@example.com', audience: 'it' }),
    });
    fireEvent.change(screen.getByLabelText('จำนวนนาทีสำหรับแจ้ง IT เมื่องานยังไม่มีคนรับ'), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText('จำนวนนาทีสำหรับแจ้งหัวหน้าเมื่องานรออนุมัติ'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'บันทึกเงื่อนไขอีเมล' }));
    expect(await screen.findByText('บันทึกเงื่อนไขอีเมลแล้ว')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/settings/ticket-mail', {
      method: 'PUT', body: JSON.stringify({ ...policy, unclaimedMinutes: 20, approvalMinutes: 5 }),
    });
  } finally {
    localStorage.removeItem('helpdesk-sound-ticket');
    client.clear();
  }
});
