import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ItLayout from '@/components/layout/ItLayout';
import { playChatSound } from '@/features/chat/sound';
import { request } from './api';

vi.mock('@/features/chat/sound', () => ({
  playChatSound: vi.fn(),
  useChatSound: () => ({ muted: false, ready: true, toggle: vi.fn() }),
}));
vi.mock('./AccountProfile', () => ({ default: () => null }));
vi.mock('./api', () => ({
  me: vi.fn(async () => ({
    user: { id: 'admin', fullName: 'Admin', role: 'ADMIN' },
  })),
  heartbeat: vi.fn(async () => ({ ok: true })),
  logout: vi.fn(),
  request: vi.fn(),
  ItApiError: class extends Error {
    status = 401;
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('IT notifications across routes', () => {
  it('plays for new messages and tickets across routes without replaying history', async () => {
    let summary = {
      unreadCount: 0,
      newTaskCount: 0,
      recent: [] as { id: string; createdAt: string }[],
      recentTickets: [{ id: 'existing-ticket', createdAt: '2026-10-28T09:00:00Z', ticketNumber: 'CJL-001', title: 'Existing ticket' }],
    };
    vi.mocked(request).mockImplementation(async (path) =>
      (path === '/approvals' ? [] : summary) as never,
    );
    class Stream {
      static instance: Stream;
      handlers = new Map<string, () => void>();
      close = vi.fn();
      constructor() {
        Stream.instance = this;
      }
      addEventListener(name: string, fn: () => void) {
        this.handlers.set(name, fn);
      }
    }
    vi.stubGlobal('EventSource', Stream);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createMemoryRouter(
      [
        {
          path: '/it',
          Component: ItLayout,
          children: [
            { path: 'dashboard', element: <p>Dashboard content</p> },
            { path: 'profile', element: <p>Profile content</p> },
          ],
        },
      ],
      { initialEntries: ['/it/dashboard'] },
    );
    const view = render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByText('Dashboard content');
    await waitFor(() => expect(client.getQueryData(['it', 'notifications', 'admin'])).toEqual(summary));
    expect(playChatSound).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'แจ้งเตือน Ticket ใหม่' })).not.toBeInTheDocument();
    await act(async () => {
      await router.navigate('/it/profile');
    });
    await screen.findByText('Profile content');
    summary = {
      ...summary,
      unreadCount: 5,
      recent: [{ id: 'incoming', createdAt: '2026-10-28T12:00:00Z' }],
    };
    act(() => Stream.instance.handlers.get('notification')?.());
    expect(
      await screen.findByLabelText('ข้อความที่ยังไม่อ่าน 5 ข้อความ'),
    ).toHaveTextContent('5');
    expect(playChatSound).toHaveBeenCalledTimes(1);
    summary = {
      ...summary,
      newTaskCount: 1,
      recentTickets: [{ id: 'new-ticket', createdAt: '2026-10-28T13:00:00Z', ticketNumber: 'CJL-002', title: 'Printer offline' }, ...summary.recentTickets],
    };
    act(() => Stream.instance.handlers.get('notification')?.());
    await waitFor(() => expect(playChatSound).toHaveBeenCalledTimes(2));
    expect(await screen.findByLabelText('งานใหม่ 1 รายการ')).toHaveTextContent('งานใหม่ 1');
    const popup = await screen.findByRole('region', { name: 'แจ้งเตือน Ticket ใหม่' });
    expect(popup).toHaveTextContent('CJL-002');
    expect(popup).toHaveTextContent('Printer offline');
    fireEvent.click(screen.getByRole('button', { name: 'รับทราบ' }));
    expect(popup.parentElement).toHaveAttribute('data-closing', 'true');
    await waitFor(() => expect(popup).not.toBeInTheDocument());
    expect(screen.getByLabelText('ข้อความที่ยังไม่อ่าน 5 ข้อความ')).toHaveTextContent('5');
    summary = { ...summary, unreadCount: 0 };
    act(() => Stream.instance.handlers.get('notification')?.());
    await waitFor(() =>
      expect(
        screen.queryByLabelText('ข้อความที่ยังไม่อ่าน 5 ข้อความ'),
      ).not.toBeInTheDocument(),
    );
    expect(playChatSound).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('งานใหม่ 1 รายการ')).toBeInTheDocument();
    summary = { ...summary, newTaskCount: 0 };
    act(() => Stream.instance.handlers.get('notification')?.());
    await waitFor(() => expect(screen.queryByLabelText('งานใหม่ 1 รายการ')).not.toBeInTheDocument());
    expect(playChatSound).toHaveBeenCalledTimes(2);
    summary = {
      ...summary,
      recentTickets: [{ id: 'another-ticket', createdAt: '2026-10-28T14:00:00Z', ticketNumber: 'CJL-003', title: 'Monitor offline' }, ...summary.recentTickets],
    };
    act(() => Stream.instance.handlers.get('notification')?.());
    expect(await screen.findByRole('region', { name: 'แจ้งเตือน Ticket ใหม่' })).toHaveTextContent('CJL-003');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'แจ้งเตือน Ticket ใหม่' })).not.toBeInTheDocument(), { timeout: 6500 });
    view.unmount();
    expect(Stream.instance.close).toHaveBeenCalled();
    client.clear();
  }, 15_000);
});
