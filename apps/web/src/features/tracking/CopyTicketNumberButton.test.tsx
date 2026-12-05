import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CopyTicketNumberButton } from '@/pages/TrackingPage';

describe('tracking ticket number copy button', () => {
  it('copies only the ticket number and confirms success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<CopyTicketNumberButton ticketNumber="CJL-000123" />);
    fireEvent.click(screen.getByRole('button', { name: 'คัดลอกหมายเลข Ticket CJL-000123' }));

    expect(writeText).toHaveBeenCalledWith('CJL-000123');
    expect(await screen.findByText('คัดลอกแล้ว')).toBeInTheDocument();
  });
});
