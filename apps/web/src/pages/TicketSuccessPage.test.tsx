import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TicketSuccessPage from './TicketSuccessPage';
import { receiptPng } from '@/features/ticket-wizard/receipt-image';

vi.mock('@/features/ticket-wizard/receipt-image', async (original) => ({
  ...(await original<
    typeof import('@/features/ticket-wizard/receipt-image')
  >()),
  receiptPng: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sessionStorage.clear();
});
function setup() {
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/report/success',
          state: {
            ticketNumber: 'CJL-000123',
            createdAt: '2026-10-15T00:00:00Z',
          },
        },
      ]}
    >
      <TicketSuccessPage />
    </MemoryRouter>,
  );
}

describe('success ticket actions', () => {
  it('copies a PNG ClipboardItem for pasting into another application', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { write } });
    class Item {
      constructor(public data: Record<string, Promise<Blob>>) {}
    }
    vi.stubGlobal('ClipboardItem', Item);
    setup();
    expect(
      screen.queryByRole('button', { name: 'พิมพ์' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'คัดลอกภาพ' }));
    expect(
      await screen.findByText('คัดลอกภาพแล้ว สามารถกด Ctrl+V เพื่อวางได้เลย'),
    ).toBeInTheDocument();
    expect(await write.mock.calls[0][0][0].data['image/png']).toBeInstanceOf(
      Blob,
    );
    expect(receiptPng).toHaveBeenCalledWith({
      ticketNumber: 'CJL-000123',
      createdAt: '2026-10-15T00:00:00Z',
    }, 'th');
  });
  it('offers saving the image when clipboard is unavailable', async () => {
    vi.stubGlobal('navigator', {});
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'คัดลอกภาพ' }));
    expect(
      await screen.findByText(
        'คัดลอกภาพไม่ได้ กรุณาอนุญาต Clipboard หรือใช้ปุ่มบันทึกภาพแทน',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'บันทึกภาพ' })).toBeEnabled();
  });
  it('downloads a PNG named after the reference', async () => {
    const create = vi.fn(() => 'blob:test');
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: vi.fn() });
    let downloadedName = '';
    vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) { downloadedName = this.download; });
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'บันทึกภาพ' }));
    expect(await screen.findByText('ดาวน์โหลดภาพตั๋วแล้ว')).toBeInTheDocument();
    expect(downloadedName).toBe('CJL-000123.png');
    expect(create).toHaveBeenCalledWith(expect.any(Blob));
    await new Promise((resolve) => setTimeout(resolve, 1100));
  });
});
