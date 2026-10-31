import { describe, expect, it } from 'vitest';
import { referenceBars, receiptSvg } from './receipt-image';

describe('receipt image', () => {
  it('encodes the full reference including start/stop symbols and quiet zones', () => {
    const result = referenceBars('CJL-000123');
    expect(result.bars).toHaveLength(60);
    expect(result.bars[0]).toEqual({ x: 12, width: 1 });
    const last = result.bars.at(-1)!;
    expect(result.width - last.x - last.width).toBe(12);
    expect(referenceBars('CJL-000124').bars).not.toEqual(result.bars);
  });
  it('uses the same reference and barcode in the export image, including old references', () => {
    for (const ticketNumber of ['CJL-000001', 'CJL-2026000001']) {
      const svg = receiptSvg({
        ticketNumber,
        createdAt: '2026-10-15T01:00:00Z',
      });
      expect(svg).toContain(ticketNumber);
      expect(svg).toContain('08:00');
      expect(svg).toContain('width="1200"');
    }
  });
  it('rejects invalid references instead of inserting arbitrary SVG markup', () => {
    expect(() => referenceBars('<script>')).toThrow();
  });
});

 it('shows the complete category safely and grows the ticket for multiple lines', () => {
   const svg = receiptSvg({ ticketNumber: 'CJL-000123', createdAt: '2026-10-15T01:00:00Z', categoryPath: 'โปรแกรม / ระบบงาน / Manhattan WMoS / Resend / PO & <test>' });
   expect(svg).toContain('ประเภทปัญหา');
   expect(svg).toContain('Manhattan WMoS');
   expect(svg).toContain('PO');
   expect(svg).toContain('&amp;');
   expect(svg).toContain('&lt;test&gt;');
   expect(svg).not.toContain('<test>');
   expect(Number(/height="(\d+)"/.exec(svg)?.[1])).toBeGreaterThan(680);
 });
