export class Howl {
  constructor(options: { src: string[]; volume?: number; preload?: boolean; onloaderror?: (id: number, error: unknown) => void; onplayerror?: (id: number, error: unknown) => void });
  play(): number;
  stop(): this;
  on(event: string, callback: (...args: unknown[]) => void): this;
  once(event: string, callback: (...args: unknown[]) => void): this;
  state(): 'unloaded' | 'loading' | 'loaded';
}
export const Howler: {
  ctx: AudioContext | null;
  noAudio: boolean;
  autoSuspend: boolean;
};
