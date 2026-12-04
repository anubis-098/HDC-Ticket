import { usePublicLanguage } from '@/app/public-language';
import { useFormContext, useWatch } from 'react-hook-form';
import type { TicketDraft } from '../types';
import { DescriptionEditor } from './DescriptionEditor';
import { AttachmentPreview } from '@/components/ReportContent';
import { FileText, Paperclip, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { ApprovalFields } from './ApprovalFields';

export function ProblemStep({
  categoryPath,
  files,
  onFilesChange,
}: {
  categoryPath: string;
  files: File[];
  onFilesChange: (files: File[]) => void;
}) {
  const { t } = usePublicLanguage();
  const [fileError, setFileError] = useState('');
  const attachments = useRef<HTMLDivElement>(null);
  const { control } = useFormContext<TicketDraft>();
  const evidenceSelected = useWatch({ control, name: 'approvalMethod' }) === 'EVIDENCE';
  return (
    <div className="form-fields" onPaste={(event) => {
      const pasted = Array.from(event.clipboardData.files);
      if (!pasted.length) return;
      event.preventDefault();
      if (files.length + pasted.length > 6 || pasted.some((file) => !file.size || file.size > 20 * 1024 * 1024) || [...files, ...pasted].reduce((total, file) => total + file.size, 0) > 80 * 1024 * 1024) { setFileError(t('แนบได้สูงสุด 6 ไฟล์ ไฟล์ละไม่เกิน 20 MB และรวมไม่เกิน 80 MB', "Attach up to 6 files, 20 MB each and 80 MB total.")); return; }
      setFileError(''); onFilesChange([...files, ...pasted]);
    }}>
      <div className="problem-category-summary">
        <span>{t("หัวข้อที่เลือก", "Selected category")}</span>
        <strong>{categoryPath}</strong>
      </div>
      <DescriptionEditor />
      <ApprovalFields onEvidenceSelected={() => {
        requestAnimationFrame(() => {
          attachments.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
          attachments.current?.focus({ preventScroll: true });
        });
      }} />
      <div ref={attachments} tabIndex={-1} className="report-attachments" style={evidenceSelected ? { padding: 16, border: '2px solid #168bc0', borderRadius: 12, background: '#f0f9ff', boxShadow: '0 0 0 4px #168bc020' } : undefined}>
        {evidenceSelected && <p role="status" style={{ color: '#076b9a', fontWeight: 600, marginBottom: 12 }}>{t("แนบหลักฐานการยืนยันที่นี่", "Attach proof of approval here.")}</p>}
        <label htmlFor="report-files">
          <Paperclip size={17} /> {t("แนบรูปหรือไฟล์", "Attach an image or file")}{' '}
          <small>{t("ไม่เกิน 20 MB ต่อไฟล์ · สูงสุด 6 ไฟล์ · รวมไม่เกิน 80 MB", "Up to 20 MB each, 6 files and 80 MB total")}</small>
        </label>
        <input
          id="report-files"
          type="file"
          multiple
          onChange={(event) => {
            const selected = Array.from(event.target.files ?? []);
            event.target.value = '';
            if ([...files, ...selected].reduce((total, file) => total + file.size, 0) > 80 * 1024 * 1024) {
              setFileError(t('ขนาดไฟล์รวมต้องไม่เกิน 80 MB', "Attachments must total 80 MB or less."));
              return;
            }
            if (
              selected.some(
                (file) => !file.size || file.size > 20 * 1024 * 1024,
              )
            ) {
              setFileError(t('ไฟล์แต่ละไฟล์ต้องมีขนาดไม่เกิน 20 MB', "Each file must be 20 MB or smaller."));
              return;
            }
            if (files.length + selected.length > 6) {
              setFileError(t('แนบได้สูงสุด 6 ไฟล์', "You can attach up to 6 files."));
              return;
            }
            setFileError('');
            onFilesChange([...files, ...selected]);
          }}
        />
        {fileError && (
          <p role="alert" className="field-error">
            {fileError}
          </p>
        )}
        {files.length > 0 && (
          <ul>
            {files.map((file, index) => (
              <li key={`${file.name}-${index}`}>
                {/^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(file.type) ? (
                  <AttachmentPreview file={file} />
                ) : (
                  <FileText size={16} />
                )}
                <span>{file.name}</span>
                <small>{(file.size / 1024 / 1024).toFixed(1)} MB</small>
                <button
                  type="button"
                  aria-label={t(`นำ ${file.name} ออก`, `Remove ${file.name}`)}
                  onClick={() =>
                    onFilesChange(files.filter((_, i) => i !== index))
                  }
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
