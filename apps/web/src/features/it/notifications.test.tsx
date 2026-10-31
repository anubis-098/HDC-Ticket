import { transferableAbortController } from 'node:util';
import { act, render, screen, waitFor } from '@testing-library/react';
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
  it('plays once on a new message, updates the Task badge, and survives navigation', async () => {
    let summary = {
      unreadCount: 0,
      recent: [] as { id: string; createdAt: string }[],
    };
    vi.mocked(request).mockImplementation(async () => summary as never);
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
    vi.stubGlobal('AbortController', transferableAbortController().constructor);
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
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(playChatSound).not.toHaveBeenCalled();
    await act(async () => {
      await router.navigate('/it/profile');
    });
    await screen.findByText('Profile content');
    summary = {
      unreadCount: 5,
      recent: [{ id: 'incoming', createdAt: '2026-10-28T12:00:00Z' }],
    };
    act(() => Stream.instance.handlers.get('notification')?.());
    expect(
      await screen.findByLabelText('ข้อความที่ยังไม่อ่าน 5 ข้อความ'),
    ).toHaveTextContent('5');
    expect(playChatSound).toHaveBeenCalledTimes(1);
    summary = { ...summary, unreadCount: 0 };
    act(() => Stream.instance.handlers.get('notification')?.());
    await waitFor(() =>
      expect(
        screen.queryByLabelText('ข้อความที่ยังไม่อ่าน 5 ข้อความ'),
      ).not.toBeInTheDocument(),
    );
    expect(playChatSound).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(Stream.instance.close).toHaveBeenCalled();
    client.clear();
  });
});
