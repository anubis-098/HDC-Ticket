import { useState } from 'react';
import { Check, Copy, Download, ImageIcon, ArrowRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { Receipt } from '@/features/ticket-wizard/types';
import {
  receiptImageUrl,
  receiptPng,
} from '@/features/ticket-wizard/receipt-image';

function readReceipt(state: unknown): Receipt | null {
  try {
    const value =
      state ?? JSON.parse(sessionStorage.getItem('helpdesk-receipt') ?? 'null');
    if (
      value &&
      typeof value === 'object' &&
      'ticketNumber' in value &&
      typeof value.ticketNumber === 'string' &&
      /^CJL-\d+$/.test(value.ticketNumber) &&
      'createdAt' in value &&
      typeof value.createdAt === 'string' &&
      Number.isFinite(Date.parse(value.createdAt))
    )
      return value as Receipt;
  } catch {
    return null;
  }
  return null;
}

export default function TicketSuccessPage() {
  const location = useLocation();
  const receipt = readReceipt(location.state);
  const [copyStatus, setCopyStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  if (!receipt)
    return (
      <section className="page-card">
        <h1>ยังไม่มีเลขอ้างอิงในหน้านี้</h1>
        <p>เริ่มแจ้งปัญหาเพื่อส่งเรื่องให้เจ้าหน้าที่ IT</p>
        <Button asChild>
          <Link to="/report">เริ่มแจ้งปัญหา</Link>
        </Button>
      </section>
    );
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `หมายเลข Ticket: ${receipt!.ticketNumber}`,
      );
      setCopyStatus(`คัดลอกหมายเลข Ticket: ${receipt!.ticketNumber} แล้ว`);
    } catch {
      setCopyStatus('คัดลอกไม่ได้ กรุณาเลือกและคัดลอกเลขอ้างอิงด้านบน');
    }
  }
  async function exportImage(save: boolean) {
    if (!receipt || exporting) return;
    setExporting(true);
    try {
      if (save) {
        const url = URL.createObjectURL(await receiptPng(receipt));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${receipt.ticketNumber}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setCopyStatus('ดาวน์โหลดภาพตั๋วแล้ว');
      } else {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined')
          throw new Error('Clipboard unavailable');
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': receiptPng(receipt) }),
        ]);
        setCopyStatus('คัดลอกภาพแล้ว สามารถกด Ctrl+V เพื่อวางได้เลย');
      }
    } catch {
      setCopyStatus(
        save
          ? 'บันทึกภาพไม่สำเร็จ กรุณาลองอีกครั้ง'
          : 'คัดลอกภาพไม่ได้ กรุณาอนุญาต Clipboard หรือใช้ปุ่มบันทึกภาพแทน',
      );
    } finally {
      setExporting(false);
    }
  }
  return (
    <section className="success-card">
      <span className="success-check">
        <Check size={38} aria-hidden="true" />
      </span>
      <span className="eyebrow">ส่งเรื่องถึงเจ้าหน้าที่แล้ว</span>
      <h1>แจ้งปัญหาสำเร็จ</h1>
      <p>เจ้าหน้าที่ IT จะติดต่อกลับตามข้อมูลที่คุณแจ้งไว้</p>
      <div className="receipt orange-receipt">
        <img
          src={receiptImageUrl(receipt)}
          alt={`ตั๋วแจ้งปัญหา ${receipt.ticketNumber} พร้อมบาร์โค้ด`}
        />
        <div className="sr-only">
          <span>เลขอ้างอิงของคุณ</span>
          <strong>{receipt.ticketNumber}</strong>
          {receipt.categoryPath && <span>ประเภทปัญหา: {receipt.categoryPath}</span>}
          <small>
            {new Date(receipt.createdAt).toLocaleString('th-TH', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </small>
        </div>
      </div>
      <p className="receipt-hint">
        เก็บเลขนี้ไว้สำหรับแจ้งเจ้าหน้าที่เมื่อต้องการติดตามเรื่อง
      </p>
      <div className="success-actions">
        <Button type="button" variant="outline" onClick={copy}>
          <Copy size={18} /> คัดลอกเลขอ้างอิง
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={exporting}
          onClick={() => void exportImage(false)}
        >
          <ImageIcon size={18} /> คัดลอกภาพ
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={exporting}
          onClick={() => void exportImage(true)}
        >
          <Download size={18} /> บันทึกภาพ
        </Button>
      </div>
      <p role="status" className="copy-status">
        {copyStatus}
      </p>
      <Button asChild>
        <Link to="/report">
          แจ้งปัญหาใหม่ <ArrowRight size={18} />
        </Link>
      </Button>
      <Link className="back-home" to="/">
        กลับหน้าหลัก
      </Link>
    </section>
  );
}
