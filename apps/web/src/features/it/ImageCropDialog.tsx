import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';

type CropDialogProps = {
  file: File;
  aspect: number;
  title: string;
  onCancel: () => void;
  onComplete: (file: File) => void;
};

export default function ImageCropDialog({ file, aspect, title, onCancel, onComplete }: CropDialogProps) {
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [error, setError] = useState('');
  const [encoding, setEncoding] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; positionX: number; positionY: number } | null>(null);

  useEffect(() => {
    const preview = image.current;
    if (!preview) return;
    const url = URL.createObjectURL(file);
    preview.src = url;
    return () => {
      preview.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    if (!stage.current || !dialog.current) return;
    const modal = dialog.current;
    if (!modal.open) modal.showModal();
    const observer = new ResizeObserver(([entry]) => {
      setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  const baseScale = imageSize.width && imageSize.height && stageSize.width && stageSize.height
    ? Math.max(stageSize.width / imageSize.width, stageSize.height / imageSize.height)
    : 0;
  const maxX = Math.max(0, (imageSize.width * baseScale * zoom - stageSize.width) / 2);
  const maxY = Math.max(0, (imageSize.height * baseScale * zoom - stageSize.height) / 2);
  const offsetX = position.x * maxX;
  const offsetY = position.y * maxY;

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!baseScale || event.button !== 0 || !event.isPrimary) return;
    drag.current = { x: event.clientX, y: event.clientY, positionX: offsetX, positionY: offsetY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !event.isPrimary) return;
    moveTo(drag.current.positionX + event.clientX - drag.current.x, drag.current.positionY + event.clientY - drag.current.y);
  }

  function moveTo(x: number, y: number) {
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    setPosition({ x: maxX ? x / maxX : 0, y: maxY ? y / maxY : 0 });
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 24 : 6;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    moveTo(offsetX + delta[0], offsetY + delta[1]);
  }

  function crop() {
    const img = image.current;
    if (!img?.naturalWidth || !img.naturalHeight || !baseScale || encoding) return;
    const sourceWidth = stageSize.width / (baseScale * zoom);
    const sourceHeight = stageSize.height / (baseScale * zoom);
    const sourceX = (img.naturalWidth - sourceWidth) / 2 - offsetX / (baseScale * zoom);
    const sourceY = (img.naturalHeight - sourceHeight) / 2 - offsetY / (baseScale * zoom);
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = Math.round(canvas.width / aspect);
    const context = canvas.getContext('2d');
    if (!context) { setError('ไม่สามารถครอปรูปภาพได้'); return; }
    setError('');
    setEncoding(true);
    context.drawImage(img, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    const filename = file.name.replace(/\.[^.]+$/, '');
    canvas.toBlob((blob) => {
      if (blob) onComplete(new File([blob], `${filename}-cropped.jpg`, { type: 'image/jpeg' }));
      else { setError('ไม่สามารถบันทึกรูปที่ครอปได้'); setEncoding(false); }
    }, 'image/jpeg', 0.9);
  }

  return (
    <dialog ref={dialog} className="crop-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); if (!encoding) onCancel(); }}>
      <div className="crop-dialog-card">
        <header>
          <div><h2>{title}</h2><p>ลากรูปหรือใช้ปุ่มลูกศรเพื่อจัดตำแหน่ง แล้วปรับด้วยแถบซูม</p></div>
          <button type="button" className="crop-close" onClick={onCancel} aria-label="ปิด" disabled={encoding}>×</button>
        </header>
        <div
          ref={stage}
          className="crop-stage"
          tabIndex={0}
          aria-label="พื้นที่ครอปรูปภาพ"
          style={{ aspectRatio: String(aspect), maxWidth: `${Math.round(aspect * 60)}vh` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={moveWithKeyboard}
        >
          <img
            ref={image}
            alt="ตัวอย่างพื้นที่ภาพที่จะบันทึก"
            draggable={false}
            onLoad={(event) => setImageSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            onError={() => setError('เปิดรูปภาพไม่ได้ กรุณาเลือกรูปใหม่')}
            style={{
              width: imageSize.width * baseScale * zoom,
              height: imageSize.height * baseScale * zoom,
              transform: `translate(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px))`,
            }}
          />
        </div>
        <label className="crop-zoom">ซูม <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><span>{Math.round(zoom * 100)}%</span></label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <footer>
          <Button type="button" variant="ghost" disabled={encoding || !baseScale} onClick={() => { setZoom(1); setPosition({ x: 0, y: 0 }); }}>จัดกึ่งกลาง</Button>
          <Button type="button" variant="outline" disabled={encoding} onClick={onCancel}>ยกเลิก</Button>
          <Button type="button" onClick={crop} disabled={!baseScale || encoding}>{encoding ? 'กำลังครอป…' : 'ใช้รูปภาพ'}</Button>
        </footer>
      </div>
    </dialog>
  );
}
