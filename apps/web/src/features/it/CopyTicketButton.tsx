import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ItTicket } from './types';

export function ticketClipboardText(ticket: ItTicket) {
  const unit = ticket.department.businessUnit;
  // HDC Support uses an internal unique code (894-SUPPORT), but its BU is 894.
  const buNumber = unit.code?.match(/^\d+/)?.[0] ?? unit.code;
  return [
    `DC / Site : ${[buNumber, unit.site.name].filter(Boolean).join(' ')} - ${unit.name}`,
    `User (ชื่อ-นามสกุล) : ${ticket.requesterName}`,
    `แผนก (Department) : ${ticket.department.name}`,
    `เบอร์ติดต่อ (Phone) : ${ticket.requesterPhone}`,
    `กรุณาระบุรายละเอียดของปัญหา : ${ticket.description}`,
    `Ticket by: ${ticket.assignee?.fullName ?? 'ยังไม่มีผู้รับผิดชอบ'}`,
  ].join('\n');
}

export function CopyTicketButton({ ticket }: { ticket: ItTicket }) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(ticketClipboardText(ticket));
      setState('copied');
    } catch {
      setState('error');
    }
  }
  return (
    <span className="ticket-copy-control">
      <Button
        type="button"
        variant="ghost"
        onClick={() => void copy()}
        aria-label={`คัดลอกข้อมูล ${ticket.ticketNumber}`}
        title="คัดลอกข้อมูลแจ้งปัญหา"
      >
        {state === 'copied' ? <Check size={16} /> : <Copy size={16} />}
      </Button>
      <span
        role="status"
        className={state === 'error' ? 'field-error' : 'sr-only'}
      >
        {state === 'copied'
          ? 'คัดลอกข้อมูลแล้ว'
          : state === 'error'
            ? 'คัดลอกไม่ได้ กรุณาอนุญาต Clipboard'
            : ''}
      </span>
    </span>
  );
}
