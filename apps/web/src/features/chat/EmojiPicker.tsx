import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Smile } from 'lucide-react';
import './chat.css';

const emojis = [
  '😀', '😃', '😄', '😁', '😊', '🙂', '😉', '😍',
  '🥰', '😎', '🤔', '😅', '😂', '🥹', '😢', '😭',
  '😮', '😱', '😴', '😤', '👍', '👎', '👌', '🙏',
  '👏', '🙌', '💪', '🤝', '❤️', '💛', '💚', '💙',
  '🎉', '✨', '🔥', '✅', '❌', '⚠️', '📌', '💻',
  '🖥️', '🖨️', '📱', '📎', '🔧', '🛠️', '🚚', '📦',
];

export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const { t } = usePublicLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!open || !panel.current || !trigger.current) return;
    const picker = panel.current;
    const button = trigger.current;
    const viewport = window.visualViewport;
    const position = () => {
      const anchor = button.getBoundingClientRect();
      const inset = 8;
      const left = (viewport?.offsetLeft ?? 0) + inset;
      const top = (viewport?.offsetTop ?? 0) + inset;
      const right = left + (viewport?.width ?? window.innerWidth) - 2 * inset;
      const bottom = top + (viewport?.height ?? window.innerHeight) - 2 * inset;
      const above = Math.max(0, anchor.top - top - inset);
      const below = Math.max(0, bottom - anchor.bottom - inset);
      picker.style.width = `${Math.max(0, Math.min(320, right - left))}px`;
      picker.style.maxHeight = '';
      const naturalHeight = picker.getBoundingClientRect().height;
      const openAbove = above >= naturalHeight || above > below;
      picker.style.maxHeight = `${openAbove ? above : below}px`;
      const height = picker.getBoundingClientRect().height;
      picker.style.left = `${Math.max(left, Math.min(anchor.left, right - picker.getBoundingClientRect().width))}px`;
      picker.style.top = `${Math.max(top, Math.min(openAbove ? anchor.top - height - inset : anchor.bottom + inset, bottom - height))}px`;
    };
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target) && !picker.contains(event.target))
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.focus();
      }
    };
    position();
    picker.focus({ preventScroll: true });
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [open]);
  return (
    <div className="chat-emoji" ref={root}>
      <button ref={trigger} type="button" className="chat-emoji-trigger" aria-label={t('เลือก Emoji', 'Choose emoji')} title="Emoji" disabled={disabled} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Smile size={19} />
      </button>
      {open && createPortal(
        <div ref={panel} className="chat-emoji-picker" role="dialog" aria-label="Emoji" tabIndex={0}>
          <div className="chat-emoji-grid">
            {emojis.map((emoji) => (
              <button type="button" key={emoji} aria-label={t(`เพิ่ม ${emoji}`, `Add ${emoji}`)} onClick={() => { onPick(emoji); setOpen(false); trigger.current?.focus(); }}>
                {emoji}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
import { usePublicLanguage } from '@/app/public-language';
