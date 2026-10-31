import { Howl, Howler } from 'howler';
import { useEffect, useSyncExternalStore } from 'react';

let player: Howl | undefined;
let muted = false;
let ready = false;
let lastPlayed = 0;
let initialized = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function initialize() {
  if (initialized) return;
  initialized = true;
  try {
    muted = localStorage.getItem('helpdesk-chat-muted') === 'true';
  } catch {
    /* optional storage */
  }
  player = new Howl({
    src: ['/sounds/chat-notification.wav'],
    volume: 0.45,
    preload: true,
  });
  player.on('unlock', () => {
    ready = true;
    notify();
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
        })
        .catch(() => undefined);
    } else {
      ready = true;
      notify();
    }
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
  window.addEventListener('storage', (event) => {
    if (event.key === 'helpdesk-chat-muted') {
      muted = event.newValue === 'true';
      notify();
    }
  });
  notify();
}

export function playChatSound() {
  initialize();
  if (muted || !ready || Date.now() - lastPlayed < 800) return;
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
              ready = true;
              notify();
              playChatSound();
            })
            .catch(() => undefined);
        else {
          ready = true;
          playChatSound();
        }
      }
      notify();
    },
  };
}
