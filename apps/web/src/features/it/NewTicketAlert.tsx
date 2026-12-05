import { TicketPlus } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { CSSProperties } from 'react';
import type { IncomingMessage } from '@/features/chat/incoming-messages';
import { Button } from '@/components/ui/button';
import './new-ticket-alert.css';

export const newTicketAlertDuration = 5000;
export const newTicketAlertExitDuration = 280;

export type NewTicketNotice = {
  userId: string;
  ticket: IncomingMessage & { ticketNumber?: string; title?: string };
  count: number;
  closing?: boolean;
};

export function NewTicketAlert({ notice, onAcknowledge }: {
  notice: NewTicketNotice;
  onAcknowledge: () => void;
}) {
  const { ticket, count } = notice;
  return createPortal(
    <div className="new-ticket-alert-layer" data-closing={notice.closing || undefined}
      style={{ '--ticket-alert-exit': `${newTicketAlertExitDuration}ms` } as CSSProperties}>
      <section className="new-ticket-alert" aria-label="แจ้งเตือน Ticket ใหม่">
        <div className="new-ticket-alert-symbol" aria-hidden="true"><TicketPlus size={29} /></div>
        <div className="new-ticket-alert-content" role="status" aria-atomic="true">
          <h2>{count === 1 ? 'มี Ticket ใหม่' : `มี Ticket ใหม่ ${count} รายการ`}</h2>
          {ticket.ticketNumber && <span className="new-ticket-alert-number">{ticket.ticketNumber}</span>}
          <p>{ticket.title || 'ตรวจสอบรายการในเมนู Task'}</p>
        </div>
        <Button type="button" className="new-ticket-alert-acknowledge" disabled={notice.closing} onClick={onAcknowledge}>รับทราบ</Button>
        <div className="new-ticket-alert-timer" aria-hidden="true" style={{ animationDuration: `${newTicketAlertDuration}ms` }} />
      </section>
    </div>,
    document.body,
  );
}
