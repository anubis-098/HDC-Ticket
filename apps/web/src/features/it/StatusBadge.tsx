import { Archive, CircleAlert, CircleCheck, Clock3, LoaderCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { statusLabel, type ItStatus } from './types';

export function StatusBadge({ status }: { status: ItStatus }) {
  const Icon = {
    NEW_TASK: CircleAlert,
    IN_PROGRESS: LoaderCircle,
    PENDING: Clock3,
    SUCCESS: CircleCheck,
    CLOSED: Archive,
  }[status];
  return (
    <Badge className={`it-status-badge status-${status.toLowerCase()}`}>
      <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
      {statusLabel(status)}
    </Badge>
  );
}
