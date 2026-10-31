import { Pencil } from 'lucide-react';
import { PriorityBadge } from '@/components/PriorityBadge';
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
  const groups = [
    {
      title: 'หน่วยงานของคุณ',
      step: 0,
      lines: [names.site, names.businessUnit, names.department],
    },
    {
      title: 'ข้อมูลติดต่อ',
      step: 3,
      lines: [
        draft.employeeId,
        draft.requesterName,
        draft.requesterPhone,
        draft.requesterEmail,
      ],
    },
    { title: 'ประเภทปัญหา', step: 4, lines: [names.category] },
    {
      title: 'รายละเอียด',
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
          แบบฟอร์มแจ้งปัญหา
          <br />
          ตรวจสอบข้อมูลก่อนส่ง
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
                aria-label={`แก้ไข${group.title}`}
              >
                <Pencil size={15} aria-hidden="true" /> แก้ไข
              </button>
            </div>
            {group.step === 5 && <ReportContent text={draft.description} />}
            {group.lines.filter(Boolean).map((line, index) => (
              <p key={index}>{line}</p>
            ))}
            {group.step === 5 && (
              <p className="review-priority">
                ลำดับความสำคัญ <PriorityBadge priority={draft.priority} />
              </p>
            )}
          </section>
        ))}
        <p className="privacy-note">
          เมื่อกดส่ง ระบบจะบันทึกเรื่องแจ้งปัญหาและข้อมูลติดต่อ
          เพื่อให้เจ้าหน้าที่ IT ติดต่อกลับ
        </p>
      </div>
      <footer className="review-paper-footer">
        IT SERVICE REQUEST <span>07 / REVIEW</span>
      </footer>
    </div>
  );
}
