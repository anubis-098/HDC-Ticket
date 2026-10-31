import { useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Bold, Italic, Highlighter, ImagePlus } from 'lucide-react';
import { ReportContent } from '@/components/ReportContent';
import type { TicketDraft } from '../types';

export function DescriptionEditor() {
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
  function insert(before: string, after = '', fallback = 'ข้อความ') {
    const start = ref.current?.selectionStart ?? text.length;
    const end = ref.current?.selectionEnd ?? text.length;
    const selected = text.slice(start, end) || fallback;
    const next =
      text.slice(0, start) + before + selected + after + text.slice(end);
    if (next.length > 5000) {
      setMessage('รายละเอียดต้องไม่เกิน 5,000 ตัวอักษร');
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
      <label htmlFor="description">ปัญหาที่พบ:</label>
      <div
        className="description-toolbar"
        role="group"
        aria-label="จัดรูปแบบข้อความ"
      >
        <button
          type="button"
          aria-label="ตัวหนา"
          title="ตัวหนา"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert('**', '**')}
        >
          <Bold size={18} />
        </button>
        <button
          type="button"
          aria-label="ตัวเอียง"
          title="ตัวเอียง"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert('*', '*')}
        >
          <Italic size={18} />
        </button>
        <button
          type="button"
          aria-label="ไฮไลท์"
          title="ไฮไลท์"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert('==', '==')}
        >
          <Highlighter size={18} />
        </button>
        <button
          type="button"
          aria-label="เพิ่มรูปจากลิงก์"
          title="เพิ่มรูปจากลิงก์"
          onClick={() => setLinkOpen(!linkOpen)}
        >
          <ImagePlus size={18} />
        </button>
        <small>เลือกข้อความแล้วกดจัดรูปแบบ</small>
      </div>
      {linkOpen && (
        <div className="description-image-link">
          <input
            aria-label="ลิงก์รูปภาพ"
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
                setMessage('กรุณาใส่ลิงก์รูปภาพ HTTPS ที่ถูกต้อง');
                return;
              }
              insert(`\n![รูปประกอบ](${url})\n`, '', '');
              setLinkOpen(false);
              setUrl('');
            }}
          >
            แทรกรูป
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
        ระบุอาการและสิ่งที่ลองแก้ไขแล้ว · {text.length.toLocaleString()} / 5,000
      </small>
      {(errors.description || message) && (
        <p id="description-error" role="alert" className="field-error">
          {errors.description?.message || message}
        </p>
      )}
      {text && (
        <div className="description-preview">
          <small>ตัวอย่างข้อความ</small>
          <ReportContent text={text} />
        </div>
      )}
    </div>
  );
}
