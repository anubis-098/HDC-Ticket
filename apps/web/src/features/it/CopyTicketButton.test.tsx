import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CopyTicketButton, ticketClipboardText } from './CopyTicketButton';
import type { ItTicket } from './types';

const ticket = {
  ticketNumber: 'CJL-000001',
  requesterName: 'ทดสอบ ระบบ',
  requesterPhone: '1234',
  description: 'เปิดเครื่องไม่ได้\nหน้าจอดำ',
  department: {
    name: 'Inventory Fresh',
    businessUnit: { code: '920', name: 'Fresh Food', site: { name: 'CDC' } },
  },
  assignee: { fullName: 'IT Support' },
} as ItTicket;

describe('copy IT ticket', () => {
  it('uses the numeric BU for HDC Support rather than its internal unique key', () => {
    const hdc = {
      ...ticket,
      department: {
        name: 'IT Support',
        businessUnit: {
          code: '894-SUPPORT',
          name: 'Support',
          site: { name: 'HDC' },
        },
      },
    };
    expect(ticketClipboardText(hdc)).toContain('DC / Site : 894 HDC - Support');
  });
  it('formats all six requested fields exactly', () => {
    expect(ticketClipboardText(ticket)).toBe(
      'DC / Site : 920 CDC - Fresh Food\nUser (ชื่อ-นามสกุล) : ทดสอบ ระบบ\nแผนก (Department) : Inventory Fresh\nเบอร์ติดต่อ (Phone) : 1234\nกรุณาระบุรายละเอียดของปัญหา : เปิดเครื่องไม่ได้\nหน้าจอดำ\nTicket by: IT Support',
    );
    expect(ticketClipboardText({ ...ticket, assignee: null })).toContain(
      'Ticket by: ยังไม่มีผู้รับผิดชอบ',
    );
  });
  it('copies the requested text and confirms success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<CopyTicketButton ticket={ticket} />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('คัดลอกข้อมูลแล้ว')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(ticketClipboardText(ticket));
    vi.unstubAllGlobals();
  });
});
