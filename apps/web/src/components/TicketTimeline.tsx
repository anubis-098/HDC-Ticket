import { usePublicLanguage } from '@/app/public-language';
type TimelineEvent = {
  id: string;
  eventType: string;
  createdAt: string;
  details?: string | null;
  actor?: { fullName: string } | null;
};



export function TicketTimeline({ events = [] }: { events?: TimelineEvent[] }) {
  const { t, locale } = usePublicLanguage();
  const labels: Record<string, string> = {
    GUEST_SUBMITTED: t('พนักงานแจ้งปัญหา', "Employee reported an issue"),
    NEW_TASK: t('งานแจ้งใหม่', "New ticket"),
    ASSIGNED: t('กำหนดผู้รับผิดชอบ', "Assigned"),
    IN_PROGRESS: t('กำลังดำเนินการ', "In progress"),
    PENDING: t('รอดำเนินการ', "Pending"),
    SUCCESS: t('แก้ไขเรียบร้อย', "Resolved"),
    CLOSED: t('ปิดเคส', "Closed"),
  };
  if (!events.length) return <p className="ticket-history-empty">{t("ยังไม่มีประวัติการดำเนินงาน", "No activity yet")}</p>;
  return <ol className="it-timeline">{events.map((event) => (
    <li key={event.id} data-event={event.eventType}>
      <span className="it-timeline-dot" aria-hidden="true" />
      <div>
        <strong>{labels[event.eventType] ?? event.eventType}</strong>
        <small><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString(locale, { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' })}</time> · {event.actor?.fullName ?? t('ระบบ', "System")}</small>
        {event.details && <p>{event.details}</p>}
      </div>
    </li>
  ))}</ol>;
}
