import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';

type CropDialogProps = {
  file: File | null;
  aspect: number;
  title: string;
  onCancel: () => void;
  onComplete: (file: File) => void;
};

export default function ImageCropDialog({ file, aspect, title, onCancel, onComplete }: CropDialogProps) {
  const [source, setSource] = useState('');
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; positionX: number; positionY: number } | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSource(url);
    setZoom(1);
    setPosition({ x: 0, y: 0 });
    setImageSize({ width: 0, height: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!file || !source || !stage.current || !dialog.current) return;
    const modal = dialog.current;
    if (!modal.open) modal.showModal();
    const observer = new ResizeObserver(([entry]) => {
      setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [file, source]);

  if (!file || !source) return null;

  const baseScale = imageSize.width && imageSize.height && stageSize.width && stageSize.height
    ? Math.max(stageSize.width / imageSize.width, stageSize.height / imageSize.height)
    : 0;
  const maxX = Math.max(0, (imageSize.width * baseScale * zoom - stageSize.width) / 2);
  const maxY = Math.max(0, (imageSize.height * baseScale * zoom - stageSize.height) / 2);
  const offsetX = position.x * maxX;
  const offsetY = position.y * maxY;

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!imageSize.width) return;
    drag.current = { x: event.clientX, y: event.clientY, positionX: offsetX, positionY: offsetY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const x = Math.max(-maxX, Math.min(maxX, drag.current.positionX + event.clientX - drag.current.x));
    const y = Math.max(-maxY, Math.min(maxY, drag.current.positionY + event.clientY - drag.current.y));
    setPosition({ x: maxX ? x / maxX : 0, y: maxY ? y / maxY : 0 });
  }

  function crop() {
    const img = image.current;
    if (!img?.naturalWidth || !img.naturalHeight || !baseScale || !stageSize.width) return;
    const sourceWidth = stageSize.width / (baseScale * zoom);
    const sourceHeight = stageSize.height / (baseScale * zoom);
    const sourceX = (img.naturalWidth - sourceWidth) / 2 - offsetX / (baseScale * zoom);
    const sourceY = (img.naturalHeight - sourceHeight) / 2 - offsetY / (baseScale * zoom);
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = Math.round(canvas.width / aspect);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(img, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    const filename = (file as File).name.replace(/\.[^.]+$/, '');
    canvas.toBlob((blob) => {
      if (blob) onComplete(new File([blob], `${filename}-cropped.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.9);
  }

  return (
    <dialog ref={dialog} className="crop-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <div className="crop-dialog-card">
        <header>
          <div><span className="it-overline">IMAGE EDITOR</span><h2>{title}</h2><p>ลากเพื่อจัดตำแหน่ง แล้วปรับขนาดด้วยแถบซูม</p></div>
          <button type="button" className="crop-close" onClick={onCancel} aria-label="ปิด">×</button>
        </header>
        <div
          ref={stage}
          className="crop-stage"
          style={{ aspectRatio: String(aspect), maxWidth: `${Math.round(aspect * 60)}vh` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
        >
          <img
            ref={image}
            src={source}
            alt="ตัวอย่างพื้นที่ภาพที่จะบันทึก"
            draggable={false}
            onLoad={(event) => setImageSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            style={{ transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})` }}
          />
        </div>
        <label className="crop-zoom">ซูม <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><span>{Math.round(zoom * 100)}%</span></label>
        <footer><Button type="button" variant="outline" onClick={onCancel}>ยกเลิก</Button><Button type="button" onClick={crop} disabled={!imageSize.width || !stageSize.width}>ใช้รูปภาพ</Button></footer>
      </div>
    </dialog>
  );
}
