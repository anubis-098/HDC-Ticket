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
  const [fileError, setFileError] = useState('');
  const attachments = useRef<HTMLDivElement>(null);
  const {
    control,
    register,
    clearErrors,
    formState: { errors },
  } = useFormContext<TicketDraft>();
  const priority = useWatch({ control, name: 'priority' });
  const evidenceSelected = useWatch({ control, name: 'approvalMethod' }) === 'EVIDENCE';
  return (
    <div className="form-fields" onPaste={(event) => {
      const pasted = Array.from(event.clipboardData.files);
      if (!pasted.length) return;
      event.preventDefault();
      if (files.length + pasted.length > 6 || pasted.some((file) => !file.size || file.size > 20 * 1024 * 1024) || [...files, ...pasted].reduce((total, file) => total + file.size, 0) > 80 * 1024 * 1024) { setFileError('แนบได้สูงสุด 6 ไฟล์ ไฟล์ละไม่เกิน 20 MB และรวมไม่เกิน 80 MB'); return; }
      setFileError(''); onFilesChange([...files, ...pasted]);
    }}>
      <div className="problem-category-summary">
        <span>หัวข้อที่เลือก</span>
        <strong>{categoryPath}</strong>
      </div>
      <DescriptionEditor />
      <ApprovalFields onEvidenceSelected={() => {
        requestAnimationFrame(() => {
          attachments.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
          attachments.current?.focus({ preventScroll: true });
        });
      }} />
      <div className="form-field priority-field">
        <label htmlFor="priority">ลำดับความสำคัญของเคส</label>
        <div
          className={`report-priority-control priority-${(priority || 'MEDIUM').toLowerCase()}`}
        >
          <span className="priority-dot" aria-hidden="true" />
          <select
            id="priority"
            className={`priority-select priority-${(priority || 'MEDIUM').toLowerCase()}`}
            aria-invalid={Boolean(errors.priority)}
            aria-describedby={errors.priority ? 'priority-error' : undefined}
            {...register('priority', {
              onChange: () => clearErrors('priority'),
            })}
          >
            <option value="HIGH">High — เร่งด่วน</option>
            <option value="MEDIUM">Medium — ปกติ</option>
            <option value="LOW">Low — ไม่เร่งด่วน</option>
          </select>
        </div>
        <small>
          {priority === 'HIGH'
            ? 'เร่งด่วน · ส่งผลกระทบต่อการทำงาน ต้องการความช่วยเหลือโดยเร็ว'
            : priority === 'LOW'
              ? 'ไม่เร่งด่วน · ยังสามารถทำงานต่อได้'
              : 'ปกติ · ต้องการความช่วยเหลือตามลำดับงาน'}
        </small>
        {errors.priority && (
          <p id="priority-error" className="field-error" role="alert">
            {errors.priority.message}
          </p>
        )}
      </div>
      <div ref={attachments} tabIndex={-1} className="report-attachments" style={evidenceSelected ? { padding: 16, border: '2px solid #168bc0', borderRadius: 12, background: '#f0f9ff', boxShadow: '0 0 0 4px #168bc020' } : undefined}>
        {evidenceSelected && <p role="status" style={{ color: '#076b9a', fontWeight: 600, marginBottom: 12 }}>แนบหลักฐานการยืนยันที่นี่</p>}
        <label htmlFor="report-files">
          <Paperclip size={17} /> แนบรูปหรือไฟล์{' '}
          <small>ไม่เกิน 20 MB ต่อไฟล์ · สูงสุด 6 ไฟล์ · รวมไม่เกิน 80 MB</small>
        </label>
        <input
          id="report-files"
          type="file"
          multiple
          onChange={(event) => {
            const selected = Array.from(event.target.files ?? []);
            event.target.value = '';
            if ([...files, ...selected].reduce((total, file) => total + file.size, 0) > 80 * 1024 * 1024) {
              setFileError('ขนาดไฟล์รวมต้องไม่เกิน 80 MB');
              return;
            }
            if (
              selected.some(
                (file) => !file.size || file.size > 20 * 1024 * 1024,
              )
            ) {
              setFileError('ไฟล์แต่ละไฟล์ต้องมีขนาดไม่เกิน 20 MB');
              return;
            }
            if (files.length + selected.length > 6) {
              setFileError('แนบได้สูงสุด 6 ไฟล์');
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
                  aria-label={`นำ ${file.name} ออก`}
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
