import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ticketHeatmap } from './api';
import { TicketHeatmap } from './TicketHeatmap';

vi.mock('./api', () => ({ ticketHeatmap: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

it('shows the count for a selected day and loads the previous calendar month', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-01T02:00:00Z'));
  vi.mocked(ticketHeatmap).mockImplementation(async (month) => ({
    month,
    days: [{ date: `${month}-01`, count: month === '2026-12' ? 7 : 3 }],
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TicketHeatmap />
    </QueryClientProvider>,
  );
  const day = await screen.findByRole('button', { name: /7 Ticket/ });
  expect(day).toHaveAttribute('data-level', '3');
  fireEvent.click(day);
  expect(screen.getByText('7 Ticket')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'เดือนถัดไป' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'เดือนก่อนหน้า' }));
  expect(await screen.findByRole('button', { name: /3 Ticket/ })).toHaveAttribute('data-level', '2');
  expect(ticketHeatmap).toHaveBeenCalledWith('2026-11');
});
