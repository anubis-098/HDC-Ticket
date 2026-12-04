import { usePublicLanguage } from '@/app/public-language';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

export function ImagePreview({ src, alt }: { src: string; alt: string }) {
  const { t } = usePublicLanguage();
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className="report-image-preview"
        onClick={() => {
          setZoom(false);
          setOpen(true);
        }}
        aria-label={t(`เปิดรูป ${alt}`, `Open image: ${alt}`)}
      >
        <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" />
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className="report-image-dialog"
            onCancel={() => setOpen(false)}
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div className="report-image-tools">
              <span>{alt}</span>
              <button
                type="button"
                aria-label={zoom ? t('ย่อรูป', "Zoom out") : t('ขยายรูป', "Zoom in")}
                onClick={() => setZoom(!zoom)}
              >
                {zoom ? <ZoomOut /> : <ZoomIn />}
              </button>
              <button
                type="button"
                aria-label={t("ปิดรูป", "Close image")}
                onClick={() => setOpen(false)}
              >
                <X />
              </button>
            </div>
            <div className={`report-image-stage ${zoom ? 'is-zoomed' : ''}`}>
              <img
                src={src}
                alt={alt}
                referrerPolicy="no-referrer"
                onClick={() => setZoom(!zoom)}
              />
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}

export function AttachmentPreview({ file }: { file: File }) {
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  const attach = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const value = URL.createObjectURL(file);
    setPreview({ file, url: value });
    return () => URL.revokeObjectURL(value);
  }, [file]);
  return <div ref={attach}>{preview?.file === file && <ImagePreview src={preview.url} alt={file.name} />}</div>;
}

// Deliberately limited formatting; all content is rendered as React text, never HTML.
export function ReportContent({ text }: { text: string }) {
  const { t } = usePublicLanguage();
  const parts = text.split(
    /(!\[[^\]\n]*\]\(https:\/\/[^\s)]+\)|\*\*[^*\n]+\*\*|\*[^*\n]+\*|==[^=\n]+==)/g,
  );
  return (
    <div className="report-rich-content">
      {parts.map((part, index) => {
        const image = /^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)$/.exec(part);
        if (image)
          return (
            <ImagePreview
              key={index}
              src={image[2]}
              alt={image[1] || t('รูปประกอบปัญหา', "Issue image")}
            />
          );
        if (part.startsWith('**') && part.endsWith('**'))
          return <strong key={index}>{part.slice(2, -2)}</strong>;
        if (part.startsWith('*') && part.endsWith('*'))
          return <em key={index}>{part.slice(1, -1)}</em>;
        if (part.startsWith('==') && part.endsWith('=='))
          return <mark key={index}>{part.slice(2, -2)}</mark>;
        return <span key={index}>{part}</span>;
      })}
    </div>
  );
}
