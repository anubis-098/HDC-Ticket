import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ItAccountsPage from '@/pages/ItAccountsPage';
import ItTeamChat from './ItTeamChat';
import { OnlineAccounts } from './AccountProfile';
import * as api from './api';
vi.mock('@/features/chat/sound', () => ({ playChatSound: vi.fn(), useChatSound: () => ({ muted: false, ready: true, toggle: vi.fn() }) }));
vi.mock('./api', () => ({
  me: vi.fn(),
  request: vi.fn(),
  directory: vi.fn(),
  chatMessages: vi.fn(),
  chatEventsUrl: vi.fn(() => '/api/v1/it/chat/events'),
  sendChatMessage: vi.fn(),
  uploadChatAttachment: vi.fn(),
  uploadImage: vi.fn(),
  imageUrl: (id: string) => `/api/v1/it/images/${id}`,
}));
const user = {
  id: 'admin',
  username: 'admin',
  fullName: 'Test Admin',
  role: 'ADMIN' as const,
  presence: 'ONLINE',
};
function mount(component: React.ReactNode, centrallyManaged = false) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  });
  client.setQueryData(['it-me'], { user, centrallyManaged });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{component}</MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  HTMLElement.prototype.scrollTo = vi.fn();
  vi.clearAllMocks();
  vi.mocked(api.me).mockResolvedValue({ user });
  vi.mocked(api.request).mockImplementation(async (path) =>
    path === '/departments'
      ? [
          {
            id: 'dep',
            name: 'IT Support',
            businessUnit: { name: 'Support', site: { name: 'CDC' } },
          },
        ]
      : path === '/accounts'
        ? [user]
        : { ok: true },
  );
  vi.mocked(api.directory).mockResolvedValue([]);
  vi.mocked(api.chatMessages).mockResolvedValue({ messages: [] });
});
describe('Account and chat UI', () => {
  it('allows email preferences for centrally managed accounts while keeping profile editing in Data Center', async () => {
    vi.mocked(api.request).mockImplementation(async (path) => path === '/accounts'
      ? [{ ...user, isActive: true, email: 'central@example.com' }]
      : path === '/accounts/admin/email-notifications' ? { emailNotifications: true } : []);
    mount(<ItAccountsPage />, true);
    expect(await screen.findByText('central@example.com')).toBeInTheDocument();
    expect(screen.getByText(/บัญชีและแผนกจะบันทึกใน HDC Data Center/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'สร้าง Account' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'แก้ไข' })).not.toBeInTheDocument();
    const preference = screen.getByRole('checkbox', { name: 'แจ้งเตือนทางอีเมลให้ Test Admin' });
    expect(preference).toBeEnabled();
    fireEvent.click(preference);
    await waitFor(() => expect(preference).toBeChecked());
  });
  it('assigns a department to a centrally managed account', async () => {
    vi.mocked(api.request).mockImplementation(async (path) => {
      if (path === '/departments') return [{ id: 'dep', name: 'IT Support', businessUnit: { name: 'Support', site: { name: 'CDC' } } }];
      if (path === '/accounts') return [user];
      if (path === '/accounts/admin/department') return { departmentId: 'dep' };
      return [];
    });
    mount(<ItAccountsPage />, true);
    await screen.findByRole('option', { name: 'CDC · Support · IT Support' });
    fireEvent.change(screen.getByRole('combobox', { name: 'แผนกของ Test Admin' }), { target: { value: 'dep' } });
    fireEvent.click(screen.getByRole('button', { name: 'บันทึก' }));
    expect(await screen.findByText('บันทึกแผนกแล้ว')).toBeInTheDocument();
    expect(api.request).toHaveBeenCalledWith('/accounts/admin/department', { method: 'POST', body: JSON.stringify({ departmentId: 'dep' }) });
  });
  it('saves an email notification checkbox without editing the account profile', async () => {
    vi.mocked(api.request).mockImplementation(async (path) => {
      if (path === '/accounts') return [{ ...user, email: 'admin@example.com', isActive: true }];
      if (path === '/accounts/admin/email-notifications') return { emailNotifications: true };
      return [];
    });
    mount(<ItAccountsPage />);
    const preference = await screen.findByRole('checkbox', { name: 'แจ้งเตือนทางอีเมลให้ Test Admin' });
    expect(preference).not.toBeChecked();
    fireEvent.click(preference);
    await waitFor(() => expect(preference).toBeChecked());
    expect(api.request).toHaveBeenCalledWith('/accounts/admin/email-notifications', {
      method: 'POST', body: JSON.stringify({ enabled: true }),
    });
  });
  it('creates an account form with department dropdown and optional email indicator', async () => {
    mount(<ItAccountsPage />);
    fireEvent.click(
      await screen.findByRole('button', { name: /สร้าง Account/ }),
    );
    expect(screen.getByLabelText('รหัสพนักงาน')).toHaveAttribute(
      'maxlength',
      '8',
    );
    expect(screen.getByRole('textbox', { name: /อีเมล/ })).not.toBeRequired();
    expect(screen.getByLabelText('ไม่บังคับ')).toBeInTheDocument();
    expect(
      await screen.findByRole('option', { name: 'CDC / Support / IT Support' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Super Admin' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/รหัสผ่านเริ่มต้น/)).toHaveAttribute(
      'minlength',
      '10',
    );
  });
  it('does not fetch accounts for Department users', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    client.setQueryData(['it-me'], { user: { ...user, role: 'DEPARTMENT' } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ItAccountsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(
      screen.getByText('คุณไม่มีสิทธิ์จัดการบัญชี'),
    ).toBeInTheDocument();
    expect(api.request).not.toHaveBeenCalled();
  });
  it('shows online IT avatars, including Administrator', async () => {
    vi.mocked(api.directory).mockResolvedValue([
      { ...user, id: '1', role: 'SUPPORT', fullName: 'Online IT' },
      {
        ...user,
        id: '2',
        role: 'SUPPORT',
        fullName: 'Away IT',
        presence: 'AWAY',
      },
      user,
    ]);
    mount(<OnlineAccounts />);
    expect(await screen.findByTitle('Online IT · ONLINE')).toBeInTheDocument();
    expect(screen.queryByTitle('Away IT · AWAY')).not.toBeInTheDocument();
    expect(screen.getByTitle('Test Admin · ONLINE')).toBeInTheDocument();
  });
  it('renders image, presence and reader names without the old header description', async () => {
    vi.mocked(api.chatMessages).mockResolvedValue({
      messages: [
        {
          id: 'm',
          message: 'Hello team',
          imageId: 'image',
          createdAt: new Date().toISOString(),
          user,
          reads: [
            {
              userId: 'reader',
              fullName: 'Read User',
              readAt: new Date().toISOString(),
            },
          ],
        },
      ],
    });
    mount(<ItTeamChat />);
    expect(await screen.findByText('Hello team')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'เปิดรูป รูปแนบในแชท' }),
    ).toBeInTheDocument();
    expect(screen.getByTitle('Read User')).toBeInTheDocument();
    expect(
      screen.queryByText('ฝากข้อความให้ทีมอ่านร่วมกัน'),
    ).not.toBeInTheDocument();
  });
  it('sends task messages to the task room', async () => {
    mount(<ItTeamChat ticketId="ticket-id" />);
    fireEvent.change(screen.getByLabelText('ข้อความแชท'), {
      target: { value: 'Task note' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ส่งข้อความ' }));
    await waitFor(() =>
      expect(api.sendChatMessage).toHaveBeenCalledWith(
        'Task note',
        'ticket-id',
        undefined,
      ),
    );
  });
  it('suggests accounts when typing @ and inserts the selected username', async () => {
    vi.mocked(api.directory).mockResolvedValue([{ ...user, id: 'other', username: 'online.it', fullName: 'Online IT' }]);
    mount(<ItTeamChat />);
    await screen.findByText('เริ่มบทสนทนาได้ที่นี่');
    const value = 'ช่วยดู @on';
    fireEvent.change(screen.getByLabelText('ข้อความแชท'), { target: { value, selectionStart: value.length } });
    fireEvent.click(await screen.findByRole('option', { name: /Online IT/ }));
    expect(screen.getByLabelText('ข้อความแชท')).toHaveValue('ช่วยดู @online.it ');
  });
});
