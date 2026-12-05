import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { TicketReactions } from './TicketReactions';
import { userRequest } from './user-api';

vi.mock('./user-api', async (original) => ({
  ...await original<typeof import('./user-api')>(),
  userRequest: vi.fn(),
}));

it('reveals the people for an emoji on hover and removes the reaction from the picker', async () => {
  const user = { id: 'user', username: 'guest', fullName: 'Test User', role: 'DEPARTMENT' as const };
  const client = new QueryClient();
  vi.mocked(userRequest).mockResolvedValue({ kind: null });
  const view = render(
    <QueryClientProvider client={client}>
      <TicketReactions ticketId="ticket" user={user} reactions={[{ kind: 'LOVE', user }]} />
    </QueryClientProvider>,
  );
  const picker = screen.getByLabelText('เลือก Reaction');
  const love = screen.getByRole('button', { name: 'รักเลย' });
  expect(love).toHaveTextContent('❤️');
  expect(screen.queryByText('Test User')).not.toBeInTheDocument();
  fireEvent.mouseEnter(love);
  expect(within(screen.getByRole('tooltip')).getByText('Test User')).toBeInTheDocument();
  fireEvent.click(picker);
  fireEvent.click(within(screen.getByRole('group', { name: 'เลือก Reaction' })).getByRole('button', { name: 'รักเลย' }));
  await waitFor(() => expect(userRequest).toHaveBeenCalledWith('/tickets/ticket/reaction', {
    method: 'PUT', body: '{"kind":null}',
  }));
  view.unmount();
  client.clear();
});
