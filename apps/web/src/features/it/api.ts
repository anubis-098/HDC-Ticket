import type {
  ItChatMessage,
  ItStaff,
  ItStatus,
  ItTicket,
  ItUser,
  TrendPeriod,
  TrendPoint,
} from './types';

export class ItApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function request<T>(path: string, init?: RequestInit, area: 'it' | 'user' = 'it'): Promise<T> {
  const response = await fetch(`/api/v1/${area}${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok)
    throw new ItApiError(
      typeof payload?.message === 'string'
        ? payload.message
        : 'ระบบไม่พร้อมใช้งาน กรุณาลองอีกครั้ง',
      response.status,
    );
  return payload as T;
}

export const login = (username: string, password: string) =>
  request<{ user: ItUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
export const me = () => request<{ user: ItUser; centrallyManaged?: boolean }>('/auth/me');
export const logout = () =>
  request<{ ok: boolean }>('/auth/logout', { method: 'POST', body: '{}' });
export const dashboard = () =>
  request<{ counts: Record<ItStatus, number>; recent: ItTicket[] }>(
    '/dashboard',
  );
export const taskState = () => request<{
  site: string;
  counts: Record<ItStatus, number>;
  assignedTotal: number;
  ranking: { id: string; fullName: string; successCount: number; rank: number }[];
}[]>('/state');
export const dashboardTrend = (period: TrendPeriod) =>
  request<{ period: TrendPeriod; points: TrendPoint[] }>(
    `/dashboard/trend?period=${period}`,
  );
export const ticketHeatmap = (month: string) =>
  request<{ month: string; days: { date: string; count: number }[] }>(
    `/dashboard/ticket-heatmap?month=${encodeURIComponent(month)}`,
  );
export const dashboardBreakdown = () =>
  request<{ total: number; departments: { name: string; count: number }[]; categories: { name: string; count: number }[] }>(
    '/dashboard/breakdown',
  );
export const chatMessages = (ticketId?: string) =>
  request<{ messages: ItChatMessage[]; guestsOnline?: number }>(
    `/chat/messages${ticketId ? `?ticketId=${ticketId}` : ''}`,
  );
export const sendChatMessage = (
  message: string,
  ticketId?: string,
  imageId?: string,
) =>
  request<ItChatMessage>('/chat/messages', {
    method: 'POST',
    body: JSON.stringify({ message, ticketId, imageId }),
  });
export const chatEventsUrl = (ticketId?: string) =>
  `/api/v1/it/chat/events${ticketId ? `?ticketId=${encodeURIComponent(ticketId)}` : ''}`;
export const heartbeat = () =>
  request<{ ok: boolean }>('/presence/heartbeat', {
    method: 'POST',
    body: '{}',
  });
export const uploadChatAttachment = async (file: File) => {
  if (!file.size || file.size > 20 * 1024 * 1024)
    throw new Error('ไฟล์ต้องมีขนาดไม่เกิน 20 MB');
  const body = new FormData();
  body.append('file', file);
  return request<{ id: string; mime: string; fileName: string }>(
    '/chat/attachments',
    { method: 'POST', body },
  );
};
export const directory = () => request<ItUser[]>('/directory');
export const profile = (data: object) =>
  request<{ user: ItUser }>('/profile', {
    method: 'POST',
    body: JSON.stringify(data),
  });
export const uploadImage = async (file: File, area: 'it' | 'user' = 'it') => {
  if (file.size > 8 * 1024 * 1024) throw new Error('รูปต้องมีขนาดไม่เกิน 8 MB');
  const body = new FormData();
  body.append('image', file);
  return request<{ id: string }>('/images', { method: 'POST', body }, area);
};
export const imageUrl = (id: string) => `/api/v1/it/images/${id}`;
export const staff = () => request<ItStaff[]>('/staff');
export type TicketFilters = { sort?: string; departmentId?: string; assigneeId?: string };
export const tickets = (status: string, search: string, page: number, filters: TicketFilters = {}) =>
  request<{ items: ItTicket[]; total: number; page: number; pageSize: number }>(
    `/tickets?${new URLSearchParams({ status, search, page: String(page), sort: filters.sort ?? 'newest', departmentId: filters.departmentId ?? '', assigneeId: filters.assigneeId ?? '' })}`,
  );
export type TicketDepartmentOption = { id: string; name: string; businessUnit: { name: string; site: { name: string } } };
export const ticketDepartments = () => request<TicketDepartmentOption[]>('/departments');
export const ticket = (id: string) => request<ItTicket>(`/tickets/${id}`);
export const claim = (id: string, assigneeId: string) =>
  request<ItTicket>(`/tickets/${id}/claim`, {
    method: 'POST',
    body: JSON.stringify({ assigneeId }),
  });
export const transition = (id: string, status: ItStatus, detail?: string) =>
  request<ItTicket>(`/tickets/${id}/transition`, {
    method: 'POST',
    body: JSON.stringify({
      status,
      ...(status === 'PENDING' ? { reason: detail } : {}),
      ...(status === 'SUCCESS' ? { resolution: detail } : {}),
    }),
  });
