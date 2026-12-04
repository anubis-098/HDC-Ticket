export const soundOptions = [
  { id: 'classic', label: 'เสียงเดิม', src: '/sounds/chat-notification.wav' },
  { id: 'bell', label: 'กระดิ่ง', src: '/sounds/notification-bell.wav' },
  { id: 'pulse', label: 'สองจังหวะ', src: '/sounds/notification-pulse.wav' },
  { id: 'silent', label: 'ปิดเสียง', src: null },
] as const;

export type SoundId = typeof soundOptions[number]['id'];
export type SoundEvent = 'chat' | 'ticket' | 'approval';
const memory: Partial<Record<SoundEvent, SoundId>> = {};

export function readSound(event: SoundEvent): SoundId {
  try {
    const stored = localStorage.getItem(`helpdesk-sound-${event}`);
    return soundOptions.find(({ id }) => id === stored)?.id ?? 'classic';
  } catch {
    return memory[event] ?? 'classic';
  }
}

export function saveSound(event: SoundEvent, sound: SoundId) {
  memory[event] = sound;
  try {
    localStorage.setItem(`helpdesk-sound-${event}`, sound);
  } catch {
    // Keep the choice in memory for this browser session.
  }
}
