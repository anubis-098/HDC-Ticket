import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const audio = vi.hoisted(() => ({
  play: vi.fn(),
  resume: vi.fn(async () => undefined),
  handlers: new Map<string, () => void>(),
}));
vi.mock('howler', () => ({
  Howl: class {
    on(name: string, fn: () => void) {
      audio.handlers.set(name, fn);
    }
    play = audio.play;
  },
  Howler: { ctx: { state: 'running', resume: audio.resume } },
}));
import { playChatSound, useChatSound } from './sound';

it('requires audio activation, respects mute, and coalesces simultaneous notifications', async () => {
  const { result, unmount } = renderHook(useChatSound);
  playChatSound();
  expect(audio.play).not.toHaveBeenCalled();
  await act(async () => result.current.toggle());
  expect(audio.play).toHaveBeenCalledTimes(1);
  expect(result.current.ready).toBe(true);
  playChatSound();
  expect(audio.play).toHaveBeenCalledTimes(1);
  act(() => result.current.toggle());
  expect(result.current.muted).toBe(true);
  expect(localStorage.getItem('helpdesk-chat-muted')).toBe('true');
  const time = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2000);
  playChatSound();
  expect(audio.play).toHaveBeenCalledTimes(1);
  await act(async () => result.current.toggle());
  expect(audio.play).toHaveBeenCalledTimes(2);
  time.mockRestore();
  localStorage.removeItem('helpdesk-chat-muted');
  unmount();
});
