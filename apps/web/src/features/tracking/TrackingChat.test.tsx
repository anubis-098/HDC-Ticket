import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrackingChat } from './TrackingChat';
import { playChatSound } from '@/features/chat/sound';
import { trackingRequest } from './api';
import { userRequest } from './user-api';

vi.mock('@/features/chat/sound', () => ({
  playChatSound: vi.fn(),
  useChatSound: () => ({ muted: false, ready: true, toggle: vi.fn() }),
}));
vi.mock('./api', () => ({
  trackingRequest: vi.fn(),
  trackingFile: vi.fn(),
  trackingAvatar: (departmentId: string, staffId: string, kind = 'avatar') =>
    `/api/v1/tracking/${departmentId}/staff/${staffId}/${kind}`,
}));
vi.mock('./user-api', () => ({ userRequest: vi.fn() }));
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('user case chat sound', () => {
  it('sounds only for new IT replies and displays online status and own messages', async () => {
    const stream = new EventTarget();
    const close = vi.fn();
    const eventSource = vi.fn(function () {
      return Object.assign(stream, { close });
    });
    vi.stubGlobal('EventSource', eventSource);
    const messages = [
      {
        id: 'old',
        senderName: 'IT Support',
        message: 'รับเรื่องแล้ว',
        createdAt: '2026-10-28T10:00:00Z',
        isStaff: true,
        presence: 'ONLINE',
        image: null,
      },
    ];
    vi.mocked(trackingRequest).mockImplementation(async (path, init) => {
      if (path.endsWith('/presence'))
        return { staffOnline: 1, guestsOnline: 1 } as never;
      if (init?.method === 'POST') {
        messages.push({
          id: 'own',
          senderName: 'User',
          message: 'ขอบคุณ',
          createdAt: '2026-10-28T12:00:00Z',
          isStaff: false,
          presence: '',
          image: null,
        });
        return { id: 'own' } as never;
      }
      return { messages: [...messages], next: null } as never;
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = render(
      <QueryClientProvider client={client}>
        <TrackingChat departmentId="dep" ticketId="ticket" />
      </QueryClientProvider>,
    );
    await screen.findByText('รับเรื่องแล้ว');
    expect(await screen.findByText('ทีม IT ออนไลน์ 1 คน')).toBeInTheDocument();
    expect(playChatSound).not.toHaveBeenCalled();
    expect(eventSource).toHaveBeenCalledWith('/api/v1/tracking/dep/tickets/ticket/events');
    messages.push({
      ...messages[0],
      id: 'new',
      message: 'แก้ไขแล้วครับ',
      createdAt: '2026-10-28T11:00:00Z',
    });
    act(() => stream.dispatchEvent(new Event('chat')));
    await screen.findByText('แก้ไขแล้วครับ');
    await waitFor(() => expect(playChatSound).toHaveBeenCalledTimes(1));
    expect(screen.getByText('เจ้าหน้าที่ IT ตอบข้อความแล้ว')).toBeInTheDocument();
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['tracking-chat'] });
    });
    expect(playChatSound).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('ชื่อผู้ส่ง'), {
      target: { value: 'User' },
    });
    fireEvent.change(screen.getByLabelText('ข้อความถึง IT'), {
      target: { value: 'ขอบคุณ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ส่งข้อความ' }));
    expect(
      (await screen.findByText('ขอบคุณ', { selector: 'p' })).closest('article'),
    ).toHaveClass('own');
    expect(playChatSound).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(close).toHaveBeenCalled();
    client.clear();
  });
});

it('sends a signed-in message without a sender field', async () => {
  vi.mocked(trackingRequest).mockImplementation(async (path) => path.endsWith('/presence')
    ? { staffOnline: 1, guestsOnline: 1 } as never
    : { messages: [], next: null } as never);
  vi.mocked(userRequest).mockResolvedValue({ id: 'own' });
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <TrackingChat departmentId="dep" ticketId="ticket" accountId="user" />
    </QueryClientProvider>,
  );
  expect(screen.queryByLabelText('ชื่อผู้ส่ง')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('ข้อความถึง IT'), { target: { value: 'ขอบคุณ' } });
  fireEvent.click(screen.getByRole('button', { name: 'ส่งข้อความ' }));
  await waitFor(() => expect(userRequest).toHaveBeenCalledTimes(1));
  const [path, request] = vi.mocked(userRequest).mock.calls[0];
  expect(path).toBe('/tracking/dep/tickets/ticket/messages');
  expect(JSON.parse(String(request?.body))).toEqual({ message: 'ขอบคุณ', requestId: expect.any(String) });
  view.unmount();
  client.clear();
});

it('opens IT and department user profiles with their scoped avatar URLs', async () => {
  vi.mocked(trackingRequest).mockImplementation(async (path) => {
    if (path.endsWith('/presence'))
      return { staffOnline: 1, guestsOnline: 1 } as never;
    return {
      messages: [
        {
          id: 'profile-message',
          senderName: 'IT Profile',
          message: 'Hello user',
          createdAt: '2026-10-28T10:00:00Z',
          isStaff: true,
          presence: 'ONLINE',
          image: null,
          staff: {
            id: 'staff-1',
            fullName: 'IT Profile',
            role: 'SUPPORT',
            avatarId: 'avatar',
            coverId: 'cover',
            presence: 'ONLINE',
          },
        },
        {
          id: 'department-message',
          senderName: 'Department Profile',
          message: 'Hello IT',
          createdAt: '2026-10-28T10:01:00Z',
          isStaff: false,
          image: null,
          sender: {
            id: 'user-1',
            fullName: 'Department Profile',
            role: 'DEPARTMENT',
            avatarId: 'user-avatar',
            profileBio: 'Warehouse team',
          },
        },
      ],
      next: null,
    } as never;
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <TrackingChat departmentId="dep" ticketId="ticket" />
    </QueryClientProvider>,
  );
  const name = await screen.findByRole('button', { name: 'IT Profile' });
  fireEvent.mouseEnter(name);
  const card = await screen.findByRole('tooltip');
  expect(card).toHaveTextContent('IT Profile');
  expect(card).toHaveTextContent('Super Admin');
  expect(card).toHaveTextContent('ONLINE');
  expect(card.querySelector('.account-avatar img')).toHaveAttribute(
    'src',
    '/api/v1/tracking/dep/staff/staff-1/avatar',
  );
  expect(card.querySelector('.profile-hover-cover img')).toHaveAttribute('src', '/api/v1/tracking/dep/staff/staff-1/cover');
  expect(view.container.querySelector('[role="tooltip"]')).toBeNull();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  fireEvent.click(name);
  expect(screen.getByRole('tooltip')).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Department Profile' }));
  const userCard = screen.getByRole('tooltip');
  expect(userCard).toHaveTextContent('Warehouse team');
  expect(userCard.querySelector('img')).toHaveAttribute('src', '/api/v1/tracking/dep/tickets/ticket/senders/user-1/avatar');
  view.unmount();
  client.clear();
});
