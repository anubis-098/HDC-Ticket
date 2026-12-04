import { Howl, Howler } from 'howler';
import { useEffect, useSyncExternalStore } from 'react';
import { readSound, soundOptions, type SoundEvent, type SoundId } from './sound-preferences';

const players = new Map<SoundId, Howl>();
let muted = false;
let ready = false;
let lastPlayed = 0;
let initialized = false;
let pending: SoundEvent | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function getPlayer(sound: SoundId) {
  const src = soundOptions.find(({ id }) => id === sound)?.src;
  if (!src) return undefined;
  let player = players.get(sound);
  if (!player) {
    player = new Howl({ src: [src], volume: 0.45, preload: true });
    players.set(sound, player);
  }
  return player;
}

export async function previewSound(sound: SoundId) {
  const player = getPlayer(sound);
  if (!player) return;
  await Howler.ctx?.resume();
  player.play();
}

function initialize() {
  if (initialized) return;
  initialized = true;
  try {
    muted = localStorage.getItem('helpdesk-chat-muted') === 'true';
  } catch {
    /* optional storage */
  }
  getPlayer('classic')?.on('unlock', () => {
    ready = true;
    notify();
    if (pending) playChatSound(pending);
  });
  const unlock = (event: Event) => {
    if (
      event.target instanceof Element &&
      event.target.closest('.chat-sound-toggle')
    )
      return;
    if (Howler.ctx) {
      void Howler.ctx
        .resume()
        .then(() => {
          ready = Howler.ctx?.state === 'running';
          notify();
          if (ready && pending) playChatSound(pending);
        })
        .catch(() => undefined);
    } else {
      ready = true;
      notify();
      if (pending) playChatSound(pending);
    }
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
  window.addEventListener('storage', (event) => {
    if (event.key === 'helpdesk-chat-muted') {
      muted = event.newValue === 'true';
      if (muted) pending = undefined;
      notify();
    }
  });
  notify();
}

export function playChatSound(event: SoundEvent = 'chat') {
  initialize();
  const sound = readSound(event);
  if (muted || sound === 'silent') return;
  if (!ready) {
    pending = event;
    return;
  }
  pending = undefined;
  if (Date.now() - lastPlayed < 800) return;
  const player = getPlayer(sound);
  if (Howler.ctx && Howler.ctx.state !== 'running') {
    void Howler.ctx
      .resume()
      .then(() => {
        if (!muted && Howler.ctx?.state === 'running') player?.play();
      })
      .catch(() => undefined);
    lastPlayed = Date.now();
    return;
  }
  lastPlayed = Date.now();
  player?.play();
}

export function useChatSound() {
  const state = useSyncExternalStore(
    subscribe,
    () => `${muted}:${ready}`,
    () => 'false:false',
  );
  useEffect(initialize, []);
  return {
    muted: state.startsWith('true:'),
    ready: state.endsWith(':true'),
    toggle: () => {
      initialize();
      muted = ready ? !muted : false;
      if (muted) pending = undefined;
      try {
        localStorage.setItem('helpdesk-chat-muted', String(muted));
      } catch {
        /* optional storage */
      }
      if (!muted) {
        if (Howler.ctx)
          void Howler.ctx
            .resume()
            .then(() => {
              ready = Howler.ctx?.state === 'running';
              notify();
              if (ready) playChatSound(pending);
            })
            .catch(() => undefined);
        else {
          ready = true;
          playChatSound(pending);
        }
      }
      notify();
    },
  };
}
