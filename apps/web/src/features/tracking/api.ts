import { publicText } from '@/app/public-language';
import type { ItStatus } from '@/features/it/types';
import type { TicketPriority } from '@/components/PriorityBadge';

export type TrackingDepartment = {
  id: string;
  name: string;
  unit: string;
  site: string;
};
export type TrackingSummary = {
  department: TrackingDepartment;
  total: number;
  completed: number;
  remaining: number;
};
export type TrackingTicket = {
  id: string;
  ticketNumber: string;
  title: string;
  status: ItStatus;
  priority: TicketPriority;
  requesterName: string;
  createdAt: string;
  assignee: {
    id?: string;
    fullName: string;
    role?: 'SUPPORT' | 'ADMIN';
    avatarId?: string | null;
    coverId?: string | null;
    presence?: string;
  } | null;
  hasStatusUpdate?: boolean;
  statusUpdatedAt?: string | null;
  hasNewMessage?: boolean;
  messageActivityAt?: string | null;
};
export type TrackingDetail = TrackingTicket & {
  approvalStatus?: string;
  history?: { id: string; eventType: string; createdAt: string; details: string | null; actor: { fullName: string } | null }[];
  department: TrackingDepartment;
  description: string;
  categoryPath: string;
  categorySegments?: { name: string; key: string }[];
  pendingReason: string | null;
  resolution: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  attachments: { id: string; fileName: string; mime: string; size: number }[];
};
export type TrackingMessage = {
  staff?: { id: string; fullName: string; role: 'ADMIN' | 'SUPPORT'; avatarId: string | null; coverId?: string | null; presence: string } | null;
  sender?: Pick<import('@/features/it/types').ItUser, 'id' | 'fullName' | 'role' | 'avatarId' | 'coverId' | 'profileBio' | 'presence'> | null;
  presence?: string;
  id: string;
  senderName: string;
  message: string;
  createdAt: string;
  isStaff: boolean;
  image: { id: string; fileName: string | null; mime: string } | null;
};
export async function trackingRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`/api/v1/tracking/${path}`, {
    ...init,
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
    headers: {
      ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(result?.message || publicText('โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง', "Could not load data. Please try again."));
  return result as T;
}
export async function uploadTrackingChatAttachment(departmentId: string, ticketId: string, file: File) {
  if (!file.size || file.size > 20 * 1024 * 1024) throw new Error(publicText('ไฟล์ต้องมีขนาดไม่เกิน 20 MB', "Files must be 20 MB or smaller."));
  const body = new FormData();
  body.append('file', file);
  return trackingRequest<{ id: string; fileName: string; mime: string; size: number }>(`${departmentId}/tickets/${ticketId}/chat-attachments`, { method: 'POST', body });
}
export function trackingFile(
  departmentId: string,
  ticketId: string,
  id: string,
  kind: 'report' | 'chat' = 'report',
) {
  return `/api/v1/tracking/${encodeURIComponent(departmentId)}/tickets/${encodeURIComponent(ticketId)}/files/${encodeURIComponent(id)}?kind=${kind}`;
}
export function trackingAvatar(departmentId: string, staffId: string, kind: 'avatar' | 'cover' = 'avatar') {
  return `/api/v1/tracking/${encodeURIComponent(departmentId)}/staff/${encodeURIComponent(staffId)}/${kind}`;
}
function seenStorageKey(departmentId: string) {
  return `tracking-seen:${departmentId}`;
}
type TrackingActivity = Pick<TrackingTicket, 'id' | 'hasStatusUpdate' | 'statusUpdatedAt' | 'hasNewMessage' | 'messageActivityAt'>;
type ActivityKind = 'status' | 'message';
export function trackingTicketIsUnread(
  departmentId: string,
  ticket: TrackingActivity,
  kind: ActivityKind,
) {
  const enabled = kind === 'status' ? ticket.hasStatusUpdate : ticket.hasNewMessage;
  const activityAt = kind === 'status' ? ticket.statusUpdatedAt : ticket.messageActivityAt;
  if (!enabled || !activityAt) return false;
  try {
    const seen = JSON.parse(localStorage.getItem(seenStorageKey(departmentId)) ?? '{}') as Record<string, Partial<Record<ActivityKind, string>>>;
    const lastSeen = seen[ticket.id]?.[kind];
    return !lastSeen || Date.parse(activityAt) > Date.parse(lastSeen);
  } catch {
    return true;
  }
}
export function markTrackingTicketSeen(
  departmentId: string,
  ticket: TrackingActivity,
) {
  try {
    const key = seenStorageKey(departmentId);
    const seen = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, Partial<Record<ActivityKind, string>>>;
    seen[ticket.id] = {
      ...seen[ticket.id],
      ...(ticket.statusUpdatedAt ? { status: ticket.statusUpdatedAt } : {}),
      ...(ticket.messageActivityAt ? { message: ticket.messageActivityAt } : {}),
    };
    localStorage.setItem(key, JSON.stringify(seen));
  } catch {
    // Tracking still works if browser storage is unavailable.
  }
}
