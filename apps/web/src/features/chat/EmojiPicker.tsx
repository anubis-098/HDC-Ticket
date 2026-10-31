import { useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';

const emojis = [
  '😀', '😃', '😄', '😁', '😊', '🙂', '😉', '😍',
  '🥰', '😎', '🤔', '😅', '😂', '🥹', '😢', '😭',
  '😮', '😱', '😴', '😤', '👍', '👎', '👌', '🙏',
  '👏', '🙌', '💪', '🤝', '❤️', '💛', '💚', '💙',
  '🎉', '✨', '🔥', '✅', '❌', '⚠️', '📌', '💻',
  '🖥️', '🖨️', '📱', '📎', '🔧', '🛠️', '🚚', '📦',
];

export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="chat-emoji" ref={root}>
      <button type="button" className="chat-emoji-trigger" aria-label="เลือก Emoji" title="Emoji" disabled={disabled} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Smile size={19} />
      </button>
      {open && (
        <div className="chat-emoji-picker" role="dialog" aria-label="Emoji">
          {emojis.map((emoji) => <button type="button" key={emoji} aria-label={`เพิ่ม ${emoji}`} onClick={() => { onPick(emoji); setOpen(false); }}>{emoji}</button>)}
        </div>
      )}
    </div>
  );
}
