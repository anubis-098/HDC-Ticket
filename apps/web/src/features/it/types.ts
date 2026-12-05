import type { TicketPriority } from '@/components/PriorityBadge';

export type ItStatus =
  'NEW_TASK' | 'IN_PROGRESS' | 'PENDING' | 'SUCCESS' | 'CLOSED';
export type TrendPeriod = 'day' | 'week' | 'month';
export type TrendPoint = { date: string } & Record<ItStatus, number>;
export type TicketReactionKind = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'THANKS';
export type TicketReaction = { kind: TicketReactionKind; user: Pick<ItUser, 'id' | 'fullName' | 'avatarId'> };
export interface ItChatMessage {
  isGuest?: boolean;
  hasProfile?: boolean;
  id: string;
  message: string;
  imageId: string | null;
  image?: { id: string; mime: string; fileName: string | null } | null;
  createdAt: string;
  user: ItUser;
  reads: { userId: string; fullName: string; readAt: string }[];
}
export interface ItUser {
  id: string;
  username: string;
  fullName: string;
  role: 'SUPPORT' | 'ADMIN' | 'DEPARTMENT' | 'MANAGER';
  employeeId?: string | null;
  email?: string | null;
  emailNotifications?: boolean;
  departmentId?: string | null;
  avatarId?: string | null;
  coverId?: string | null;
  presence?: string;
  profileBio?: string | null;
  isActive?: boolean;
}
export const roleLabel = {
  MANAGER: 'Manager',
  ADMIN: 'Administrator',
  SUPPORT: 'Super Admin',
  DEPARTMENT: 'User',
};
export interface ItStaff {
  id: string;
  username: string;
  fullName: string;
}
export interface ItTicket {
  reactions?: TicketReaction[];
  approvalStatus?: string;
  approverEmail?: string | null;
  unreadMessageCount?: number;
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  status: ItStatus;
  priority: TicketPriority;
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string | null;
  employeeId: string | null;
  location: string | null;
  createdAt: string;
  resolvedAt: string | null;
  succeededAt?: string | null;
  closedAt: string | null;
  pendingReason: string | null;
  resolution: string | null;
  department: {
    name: string;
    businessUnit: { code?: string; name: string; site: { name: string } };
  };
  category: { name: string };
  categoryPath?: string;
  assignee: ItStaff | null;
  closedBy: { id: string; fullName: string } | null;
  events?: {
    id: string;
    eventType: string;
    details: string | null;
    createdAt: string;
    actor: { fullName: string } | null;
  }[];
  attachments?: { id: string; fileName: string; mime: string; size: number }[];
}
export const statusItems: { key: ItStatus; label: string; detail: string }[] = [
  {
    key: 'NEW_TASK',
    label: 'New Task',
    detail: 'งานใหม่ที่ยังไม่มีผู้รับผิดชอบ',
  },
  { key: 'IN_PROGRESS', label: 'In Progress', detail: 'IT กำลังดำเนินการ' },
  {
    key: 'PENDING',
    label: 'Pending',
    detail: 'รอข้อมูล อะไหล่ หรือการอนุมัติ',
  },
  { key: 'SUCCESS', label: 'Success', detail: 'แก้ไขแล้ว รอตรวจสอบปิดเคส' },
  { key: 'CLOSED', label: 'Closed', detail: 'ปิดเคสและเก็บประวัติแล้ว' },
];
export const statusLabel = (status: ItStatus) =>
  statusItems.find((item) => item.key === status)?.label ?? status;
