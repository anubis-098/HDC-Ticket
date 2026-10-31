export type TicketPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const label = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' }[priority];
  return (
    <span className={`priority-badge priority-${priority.toLowerCase()}`}>
      {label}
    </span>
  );
}
