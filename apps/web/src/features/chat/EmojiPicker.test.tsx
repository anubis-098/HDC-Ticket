import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmojiPicker } from './EmojiPicker';

describe('EmojiPicker', () => {
  it('keeps the scrollable dialog inside a narrow viewport and restores focus on Escape', () => {
    vi.stubGlobal('innerWidth', 320);
    vi.stubGlobal('innerHeight', 480);
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('chat-emoji-trigger') ? new DOMRect(270, 425, 44, 44) : new DOMRect(0, 0, 304, 175);
    });
    try {
      render(<EmojiPicker onPick={vi.fn()} />);
      const trigger = screen.getByRole('button', { name: 'เลือก Emoji' });
      fireEvent.click(trigger);
      const dialog = screen.getByRole('dialog', { name: 'Emoji' });
      expect(dialog).toHaveStyle({ left: '8px', width: '304px', top: '242px' });
      expect(dialog).toHaveFocus();
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(dialog).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    } finally {
      bounds.mockRestore();
      vi.unstubAllGlobals();
    }
  });
  it('lets the user append an emoji and closes the picker', () => {
    const onPick = vi.fn();
    render(<EmojiPicker onPick={onPick} />);

    fireEvent.click(screen.getByRole('button', { name: 'เลือก Emoji' }));
    fireEvent.click(screen.getByRole('button', { name: 'เพิ่ม 👍' }));

    expect(onPick).toHaveBeenCalledWith('👍');
    expect(screen.queryByRole('dialog', { name: 'Emoji' })).not.toBeInTheDocument();
  });
});
