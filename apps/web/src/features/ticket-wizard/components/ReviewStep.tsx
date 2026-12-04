import { usePublicLanguage } from '@/app/public-language';
import { Pencil } from 'lucide-react';
import { ReportContent } from '@/components/ReportContent';
import type { TicketDraft } from '../types';

export function ReviewStep({
  draft,
  names,
  files,
  onEdit,
}: {
  draft: TicketDraft;
  files: File[];
  names: {
    site: string;
    businessUnit: string;
    department: string;
    category: string;
  };
  onEdit: (step: number) => void;
}) {
  const { t } = usePublicLanguage();
  const groups = [
    {
      title: t('หน่วยงานของคุณ', "Your department"),
      step: 0,
      lines: [names.site, names.businessUnit, names.department],
    },
    {
      title: t('ข้อมูลติดต่อ', "Contact details"),
      step: 3,
      lines: [
        draft.employeeId,
        draft.requesterName,
        draft.requesterPhone,
        draft.requesterEmail,
      ],
    },
    { title: t('ประเภทปัญหา', "Issue category"), step: 4, lines: [names.category] },
    {
      title: t('รายละเอียด', "Details"),
      step: 5,
      lines: files.map((file) => `📎 ${file.name}`),
    },
  ];
  return (
    <div className="review-paper">
      <header className="review-paper-header">
        <div>
          <strong>CJ Logistics</strong>
          <span>IT HELPDESK / REQUEST FORM</span>
        </div>
        <span>
          {t("แบบฟอร์มแจ้งปัญหา", "Ticket form")}
          <br />
          {t("ตรวจสอบข้อมูลก่อนส่ง", "Review your details")}
        </span>
      </header>
      <div className="review-grid">
        {groups.map((group) => (
          <section key={group.title} className="review-section">
            <div>
              <h2>{group.title}</h2>
              <button
                type="button"
                onClick={() => onEdit(group.step)}
                aria-label={t(`แก้ไข${group.title}`, `Edit ${group.title}`)}
              >
                <Pencil size={15} aria-hidden="true" /> {t("แก้ไข", "Edit")}
              </button>
            </div>
            {group.step === 5 && <ReportContent text={draft.description} />}
            {group.lines.filter(Boolean).map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </section>
        ))}
        <p className="privacy-note">
          {t("เมื่อกดส่ง ระบบจะบันทึกเรื่องแจ้งปัญหาและข้อมูลติดต่อ เพื่อให้เจ้าหน้าที่ IT ติดต่อกลับ", "Submitting records your issue and contact details so IT can follow up.")}
        </p>
      </div>
      <footer className="review-paper-footer">
        IT SERVICE REQUEST <span>07 / REVIEW</span>
      </footer>
    </div>
  );
}
