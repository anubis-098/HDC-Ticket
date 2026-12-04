import { validationCopy } from '@/features/ticket-wizard/validation-copy';
import { usePublicLanguage } from '@/app/public-language';
import { useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Bold, Italic, Highlighter, ImagePlus } from 'lucide-react';
import { ReportContent } from '@/components/ReportContent';
import type { TicketDraft } from '../types';

export function DescriptionEditor() {
  const { t, language } = usePublicLanguage();
  const {
    control,
    register,
    setValue,
    clearErrors,
    formState: { errors },
  } = useFormContext<TicketDraft>();
  const text = useWatch({ control, name: 'description' }) || '';
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const field = register('description', {
    onChange: () => clearErrors('description'),
  });
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('');
  function insert(before: string, after = '', fallback = t('ข้อความ', "text")) {
    const start = ref.current?.selectionStart ?? text.length;
    const end = ref.current?.selectionEnd ?? text.length;
    const selected = text.slice(start, end) || fallback;
    const next =
      text.slice(0, start) + before + selected + after + text.slice(end);
    if (next.length > 5000) {
      setMessage(t('รายละเอียดต้องไม่เกิน 5,000 ตัวอักษร', "The description must be 5,000 characters or fewer."));
      return;
    }
    setValue('description', next, { shouldDirty: true });
    clearErrors('description');
    setMessage('');
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
    });
  }
  return (
    <div className="form-field description-editor">
      <label htmlFor="description">{t("ปัญหาที่พบ:", "Issue description:")}</label>
      <div
        className="description-toolbar"
        role="group"
        aria-label={t("จัดรูปแบบข้อความ", "Format text")}
      >
        <button
          type="button"
          aria-label={t("ตัวหนา", "Bold")}
          title={t("ตัวหนา", "Bold")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert('**', '**')}
        >
          <Bold size={18} />
        </button>
        <button
          type="button"
          aria-label={t("ตัวเอียง", "Italic")}
          title={t("ตัวเอียง", "Italic")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert('*', '*')}
        >
          <Italic size={18} />
        </button>
        <button
          type="button"
          aria-label={t("ไฮไลท์", "Highlight")}
          title={t("ไฮไลท์", "Highlight")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert('==', '==')}
        >
          <Highlighter size={18} />
        </button>
        <button
          type="button"
          aria-label={t("เพิ่มรูปจากลิงก์", "Add an image from a link")}
          title={t("เพิ่มรูปจากลิงก์", "Add an image from a link")}
          onClick={() => setLinkOpen(!linkOpen)}
        >
          <ImagePlus size={18} />
        </button>
        <small>{t("เลือกข้อความแล้วกดจัดรูปแบบ", "Select text to format it")}</small>
      </div>
      {linkOpen && (
        <div className="description-image-link">
          <input
            aria-label={t("ลิงก์รูปภาพ", "Image URL")}
            type="url"
            placeholder="https://…"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              try {
                const parsed = new URL(url);
                if (
                  parsed.protocol !== 'https:' ||
                  parsed.username ||
                  parsed.password ||
                  /[\s()]/.test(url)
                )
                  throw new Error();
              } catch {
                setMessage(t('กรุณาใส่ลิงก์รูปภาพ HTTPS ที่ถูกต้อง', "Enter a valid HTTPS image URL."));
                return;
              }
              insert(t(`\n![รูปประกอบ](${url})\n`, `\n![Issue image](${url})\n`), '', '');
              setLinkOpen(false);
              setUrl('');
            }}
          >
            {t("แทรกรูป", "Insert image")}
          </button>
        </div>
      )}
      <textarea
        {...field}
        ref={(element) => {
          field.ref(element);
          ref.current = element;
        }}
        id="description"
        rows={5}
        maxLength={5000}
        aria-required="true"
        aria-invalid={Boolean(errors.description)}
        aria-describedby="description-hint description-error"
      />
      <small id="description-hint">
        {t("ระบุอาการและสิ่งที่ลองแก้ไขแล้ว ·", "Describe the problem and what you have already tried ·")} {text.length.toLocaleString()} / 5,000
      </small>
      {(errors.description || message) && (
        <p id="description-error" role="alert" className="field-error">
          {errors.description?.message
            ? (language === 'en' ? validationCopy[errors.description.message] ?? errors.description.message : errors.description.message)
            : message}
        </p>
      )}
      {text && (
        <div className="description-preview">
          <small>{t("ตัวอย่างข้อความ", "Preview")}</small>
          <ReportContent text={text} />
        </div>
      )}
    </div>
  );
}
