import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TrackingPage from '@/pages/TrackingPage';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); localStorage.removeItem('tracking-seen:dep'); });
const department = { id: 'dep', name: 'Inventory Fresh', unit: 'Fresh Food', site: 'CDC' };
const ticket = { id: 'ticket', ticketNumber: 'CJL-000123', title: 'เครื่องพิมพ์ใช้งานไม่ได้', status: 'NEW_TASK', priority: 'HIGH', requesterName: 'ผู้แจ้งทดสอบ', createdAt: '2026-10-16T01:00:00Z', assignee: null };

describe('department tracking', () => {
  it('opens the assigned department when a signed-in user visits the tracking home', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const result = url.endsWith('/user/auth/me')
        ? { user: { id: 'user', departmentId: 'dep' } }
        : url.endsWith('/dep/summary') ? { department, total: 0, completed: 0, remaining: 0 }
        : { department, items: [], total: 0, pageSize: 20 };
      return new Response(JSON.stringify(result));
    }));
    const router = createMemoryRouter(['track', 'track/:departmentId'].map((path) => ({ path, Component: TrackingPage })), { initialEntries: ['/track'] });
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    expect(await screen.findByRole('region', { name: 'ภาพรวม Ticket ของแผนก' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/track/dep');
  });
  it('selects a department, shows ordered status tables and opens ticket chat', async () => {
    const getBounds = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.classList.contains('tracking-status-section')) return new DOMRect(160, 40, 700, 160);
      if (this.classList.contains('tracking-ticket-anchor')) return new DOMRect(173, 70, 82, 20);
      return getBounds.call(this);
    });
    const messages = [{ id: 'first', senderName: 'เจ้าหน้าที่ IT', message: 'กำลังตรวจสอบครับ', isStaff: true, image: null, createdAt: '2026-10-16T01:00:00Z' }];
    const requests: { url: string; body: Record<string, string> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      let result: unknown;
      if (url.includes('/public/sites')) result = [{ id: 'site', name: 'CDC' }];
      else if (url.includes('/public/business-units')) result = [{ id: 'unit', name: 'Fresh Food' }];
      else if (url.includes('/public/departments')) result = [{ id: 'dep', name: 'Inventory Fresh' }];
      else if (url.endsWith('/dep/summary')) result = { department, total: 12, completed: 7, remaining: 5 };
      else if (url.includes('/messages')) {
        if (init?.method === 'POST') {
          const body = JSON.parse(init.body as string);
          requests.push({ url, body });
          messages.push({ id: 'new', senderName: body.senderName, message: body.message, isStaff: false, image: null, createdAt: '2026-10-16T02:00:00Z' });
          result = { id: 'new' };
        } else result = { messages, next: null };
      } else if (url.includes('/tickets/ticket')) result = { ...ticket, department, description: 'กระดาษติด', categoryPath: 'อุปกรณ์ / เครื่องพิมพ์', attachments: [], pendingReason: null, resolution: null };
      else {
        const status = new URL(url, 'http://localhost').searchParams.get('status');
        const items = !status || status === 'NEW_TASK' ? [
          { ...ticket, hasNewMessage: true, messageActivityAt: '2026-10-16T01:15:00Z' },
        ] : [];
        result = { department, items, total: items.length, pageSize: 20 };
      }
      return new Response(JSON.stringify(result), { status: 200 });
    }));
    const router = createMemoryRouter(['track', 'track/:departmentId', 'track/:departmentId/:ticketId'].map((path) => ({ path, Component: TrackingPage })), { initialEntries: ['/track'] });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={router} /></QueryClientProvider>);
    await screen.findByRole('option', { name: 'CDC' });
    fireEvent.change(screen.getByLabelText('พื้นที่'), { target: { value: 'site' } });
    await screen.findByRole('option', { name: 'Fresh Food' });
    fireEvent.change(screen.getByLabelText('หน่วยงาน'), { target: { value: 'unit' } });
    await screen.findByRole('option', { name: 'Inventory Fresh' });
    fireEvent.change(screen.getByLabelText('แผนก'), { target: { value: 'dep' } });
    fireEvent.click(screen.getByRole('button', { name: 'ดูงานของแผนก' }));
    expect(await screen.findByRole('heading', { name: 'ล่าสุด · เรียงตามวันที่แจ้ง' })).toBeInTheDocument();
    const overview = await screen.findByRole('region', { name: 'ภาพรวม Ticket ของแผนก' });
    expect(overview).toHaveTextContent('เปิดทั้งหมด12');
    expect(overview).toHaveTextContent('สำเร็จ / ปิดแล้ว7');
    expect(overview).toHaveTextContent('งานคงเหลือ5');
    fireEvent.click(screen.getByRole('button', { name: 'แยกหมวดหมู่' }));
    expect(await screen.findByRole('heading', { name: 'New Task' })).toBeInTheDocument();
    expect(overview).toHaveTextContent('เปิดทั้งหมด12');
    const headings = screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent);
    expect(headings.indexOf('New Task')).toBeLessThan(headings.indexOf('Closed'));
    const ticketLink = await screen.findByRole('link', { name: /CJL-000123/ });
    const activity = screen.getByText('ข้อความใหม่').parentElement;
    expect(activity).toHaveAttribute('data-visible', 'true');
    expect(activity).toHaveAttribute('data-side', 'left');
    expect(activity).toHaveStyle({ left: '152px', top: '80px' });
    expect(activity?.parentElement).toBe(document.body);
    fireEvent.mouseEnter(ticketLink);
    expect(activity).toHaveAttribute('data-visible', 'false');
    expect(JSON.parse(localStorage.getItem('tracking-seen:dep') ?? '{}').ticket.message).toBe('2026-10-16T01:15:00Z');
    fireEvent.click(ticketLink);
    expect(await screen.findByText('กระดาษติด')).toBeInTheDocument();
    expect(await screen.findByText('กำลังตรวจสอบครับ')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('ชื่อผู้ส่ง'), { target: { value: 'พนักงานทดสอบ' } });
    fireEvent.change(screen.getByLabelText('ข้อความถึง IT'), { target: { value: 'ขอบคุณครับ' } });
    fireEvent.click(screen.getByRole('button', { name: 'ส่งข้อความ' }));
    expect(await screen.findByText('ขอบคุณครับ')).toBeInTheDocument();
    expect(requests[0]).toMatchObject({ url: '/api/v1/tracking/dep/tickets/ticket/messages', body: { senderName: 'พนักงานทดสอบ', message: 'ขอบคุณครับ' } });
    expect(requests[0].body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});
