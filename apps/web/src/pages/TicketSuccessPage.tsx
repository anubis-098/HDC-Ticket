import { usePublicLanguage } from '@/app/public-language';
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
  const { t, locale, language } = usePublicLanguage();
  const location = useLocation();
  const receipt = readReceipt(location.state);
  const [copyStatus, setCopyStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  if (!receipt)
    return (
      <section className="page-card">
        <h1>{t("ยังไม่มีเลขอ้างอิงในหน้านี้", "No reference number available")}</h1>
        <p>{t("เริ่มแจ้งปัญหาเพื่อส่งเรื่องให้เจ้าหน้าที่ IT", "Report an issue to send a ticket to IT.")}</p>
        <Button asChild>
          <Link to="/report">{t("เริ่มแจ้งปัญหา", "Report an issue")}</Link>
        </Button>
      </section>
    );
  const categoryPath = language === 'en' ? receipt.categoryPathEn ?? receipt.categoryPath : receipt.categoryPath;
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        t(`หมายเลข Ticket: ${receipt!.ticketNumber}`, `Ticket number: ${receipt!.ticketNumber}`),
      );
      setCopyStatus(t(`คัดลอกหมายเลข Ticket: ${receipt!.ticketNumber} แล้ว`, `Copied ticket number ${receipt!.ticketNumber}`));
    } catch {
      setCopyStatus(t('คัดลอกไม่ได้ กรุณาเลือกและคัดลอกเลขอ้างอิงด้านบน', "Could not copy. Select the reference number above and copy it manually."));
    }
  }
  async function exportImage(save: boolean) {
    if (!receipt || exporting) return;
    setExporting(true);
    try {
      if (save) {
        const url = URL.createObjectURL(await receiptPng(receipt, language));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${receipt.ticketNumber}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setCopyStatus(t('ดาวน์โหลดภาพตั๋วแล้ว', "Ticket image downloaded."));
      } else {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined')
          throw new Error('Clipboard unavailable');
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': receiptPng(receipt, language) }),
        ]);
        setCopyStatus(t('คัดลอกภาพแล้ว สามารถกด Ctrl+V เพื่อวางได้เลย', "Image copied. Press Ctrl+V to paste it."));
      }
    } catch {
      setCopyStatus(
        save
          ? t('บันทึกภาพไม่สำเร็จ กรุณาลองอีกครั้ง', "Could not save the image. Please try again.")
          : t('คัดลอกภาพไม่ได้ กรุณาอนุญาต Clipboard หรือใช้ปุ่มบันทึกภาพแทน', "Could not copy the image. Allow clipboard access or download the image."),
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
      <span className="eyebrow">{t("ส่งเรื่องถึงเจ้าหน้าที่แล้ว", "Sent to IT")}</span>
      <h1>{t("แจ้งปัญหาสำเร็จ", "Ticket submitted")}</h1>
      <p>{t("เจ้าหน้าที่ IT จะติดต่อกลับตามข้อมูลที่คุณแจ้งไว้", "IT will contact you using the details you provided.")}</p>
      <div className="receipt orange-receipt">
        <img
          src={receiptImageUrl(receipt, language)}
          alt={t(`ตั๋วแจ้งปัญหา ${receipt.ticketNumber} พร้อมบาร์โค้ด`, `Ticket ${receipt.ticketNumber} with barcode`)}
        />
        <div className="sr-only">
          <span>{t("เลขอ้างอิงของคุณ", "Your reference number")}</span>
          <strong>{receipt.ticketNumber}</strong>
          {categoryPath && <span>{t("ประเภทปัญหา:", "Issue category:")} {categoryPath}</span>}
          <small>
            {new Date(receipt.createdAt).toLocaleString(locale, {
              timeZone: 'Asia/Bangkok',
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </small>
        </div>
      </div>
      <p className="receipt-hint">
        {t("เก็บเลขนี้ไว้สำหรับแจ้งเจ้าหน้าที่เมื่อต้องการติดตามเรื่อง", "Keep this number handy when asking IT for an update.")}
      </p>
      <div className="success-actions">
        <Button type="button" variant="outline" onClick={copy}>
          <Copy size={18} /> {t("คัดลอกเลขอ้างอิง", "Copy reference number")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={exporting}
          onClick={() => void exportImage(false)}
        >
          <ImageIcon size={18} /> {t("คัดลอกภาพ", "Copy image")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={exporting}
          onClick={() => void exportImage(true)}
        >
          <Download size={18} /> {t("บันทึกภาพ", "Download image")}
        </Button>
      </div>
      <p role="status" className="copy-status">
        {copyStatus}
      </p>
      <Button asChild>
        <Link to="/report">
          {t("แจ้งปัญหาใหม่", "Report a new issue")} <ArrowRight size={18} />
        </Link>
      </Button>
      <Link className="back-home" to="/">
        {t("กลับหน้าหลัก", "Back to home")}
      </Link>
    </section>
  );
}
