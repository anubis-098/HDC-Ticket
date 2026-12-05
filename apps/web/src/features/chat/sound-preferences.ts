export const soundOptions = [
  { id: 'classic', label: 'เสียงเดิม', src: '/sounds/chat-notification.wav' },
  { id: 'bell', label: 'กระดิ่ง', src: '/sounds/notification-bell.wav' },
  { id: 'pulse', label: 'สองจังหวะ', src: '/sounds/notification-pulse.wav' },
  { id: 'chime', label: 'ระฆังใส', src: '/sounds/notification-chime.wav' },
  { id: 'breeze', label: 'สายลม', src: '/sounds/notification-breeze.wav' },
  { id: 'drop', label: 'หยดน้ำ', src: '/sounds/notification-drop.wav' },
  { id: 'pop', label: 'ป๊อปสั้น', src: '/sounds/notification-pop.wav' },
  { id: 'rise', label: 'ไล่เสียงขึ้น', src: '/sounds/notification-rise.wav' },
  { id: 'marimba', label: 'มาริมบา', src: '/sounds/notification-marimba.wav' },
  { id: 'knock', label: 'เคาะสองครั้ง', src: '/sounds/notification-knock.wav' },
  { id: 'spark', label: 'ประกาย', src: '/sounds/notification-spark.wav' },
  { id: 'signal', label: 'สัญญาณสามจังหวะ', src: '/sounds/notification-signal.wav' },
  { id: 'metal-strike', label: 'โลหะกระทบ · ตึ้ง', src: '/sounds/notification-metal-strike.wav' },
  { id: 'brass-call', label: 'แตรประกาศ', src: '/sounds/notification-brass-call.wav' },
  { id: 'victory', label: 'สำเร็จ · ไล่โทนขึ้น', src: '/sounds/notification-victory.wav' },
  { id: 'shatter', label: 'พลาด · กระแทกโทนลง', src: '/sounds/notification-shatter.wav' },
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
