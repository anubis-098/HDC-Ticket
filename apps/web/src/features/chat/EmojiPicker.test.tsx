import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmojiPicker } from './EmojiPicker';

describe('EmojiPicker', () => {
  it('lets the user append an emoji and closes the picker', () => {
    const onPick = vi.fn();
    render(<EmojiPicker onPick={onPick} />);

    fireEvent.click(screen.getByRole('button', { name: 'เลือก Emoji' }));
    fireEvent.click(screen.getByRole('button', { name: 'เพิ่ม 👍' }));

    expect(onPick).toHaveBeenCalledWith('👍');
    expect(screen.queryByRole('dialog', { name: 'Emoji' })).not.toBeInTheDocument();
  });
});
