type TimelineEvent = {
  id: string;
  eventType: string;
  createdAt: string;
  details?: string | null;
  actor?: { fullName: string } | null;
};

const labels: Record<string, string> = {
  GUEST_SUBMITTED: 'พนักงานแจ้งปัญหา',
  NEW_TASK: 'งานแจ้งใหม่',
  ASSIGNED: 'กำหนดผู้รับผิดชอบ',
  IN_PROGRESS: 'กำลังดำเนินการ',
  PENDING: 'รอดำเนินการ',
  SUCCESS: 'แก้ไขเรียบร้อย',
  CLOSED: 'ปิดเคส',
};

export function TicketTimeline({ events = [] }: { events?: TimelineEvent[] }) {
  if (!events.length) return <p className="ticket-history-empty">ยังไม่มีประวัติการดำเนินงาน</p>;
  return <ol className="it-timeline">{events.map((event) => (
    <li key={event.id} data-event={event.eventType}>
      <span className="it-timeline-dot" aria-hidden="true" />
      <div>
        <strong>{labels[event.eventType] ?? event.eventType}</strong>
        <small><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}</time> · {event.actor?.fullName ?? 'ระบบ'}</small>
        {event.details && <p>{event.details}</p>}
      </div>
    </li>
  ))}</ol>;
}
