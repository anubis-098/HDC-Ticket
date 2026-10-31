import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImagePreview, ReportContent } from './ReportContent';

afterEach(() => vi.restoreAllMocks());
describe('report content', () => {
  it('renders formatting while treating arbitrary HTML and unsafe images as text', () => {
    const { container } = render(<ReportContent text={'**หนา** *เอียง* ==เด่น== <script>alert(1)</script> ![unsafe](javascript:alert)'} />);
    expect(screen.getByText('หนา').tagName).toBe('STRONG');
    expect(screen.getByText('เอียง').tagName).toBe('EM');
    expect(screen.getByText('เด่น').tagName).toBe('MARK');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });
  it('opens the image in a modal and allows zoom and close', () => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    render(<ImagePreview src="https://example.com/image.png" alt="รูปทดสอบ" />);
    fireEvent.click(screen.getByRole('button', { name: 'เปิดรูป รูปทดสอบ' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ขยายรูป' }));
    expect(screen.getByRole('button', { name: 'ย่อรูป' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ปิดรูป' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
