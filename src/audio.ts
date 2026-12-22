/**
 * audio.ts — looping background music + a mute toggle (post-gesture start).
 *
 * Browsers block audio autoplay until a real user gesture, so start() must be
 * called AFTER the loading screen's "press to enter" resolves (see boot() in
 * main.ts). The <audio> element loops a single track at a gentle volume, lower
 * while the pause menu is open and silent while the tab is hidden; a small button
 * in the HUD toggles el.muted, swaps its icon and turns gray while the music is
 * off. The choice is kept for the next visit.
 * A failed media load is logged once and otherwise ignored: the game runs fine
 * without music.
 */

import { icon } from './ui/icons';
import { ASSET_BASE } from './util/assets';

const MUSIC_SRC = `${ASSET_BASE}music.mp3`;
const VOLUME = 0.2;
const QUIET_VOLUME = 0.06;
const MUTED_KEY = 'player2.muted';

// Storage throws where the browser blocks it: the choice then lasts for this visit.
function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}
function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    /* see above */
  }
}

export interface AudioController {
  /** Begin (or resume) playback. Safe to call after the enter gesture. */
  start(): void;
  /** Flip mute on/off and update the button's icon. */
  toggleMute(): void;
  /** Current mute state; assignable to force a specific state. */
  muted: boolean;
  /** Lowers the music while true. */
  quiet: boolean;
}

export function createAudio(): AudioController {
  const el = new Audio(MUSIC_SRC);
  el.loop = true;
  el.volume = VOLUME;
  el.muted = loadMuted();
  el.preload = 'auto';

  // If the file 404s or the codec is unsupported, degrade to silence.
  let failed = false;
  el.addEventListener('error', () => {
    failed = true;
    // eslint-disable-next-line no-console
    console.warn('[audio] failed to load background music:', MUSIC_SRC);
  });

  // --- Mute toggle button ---------------------------------------------------
  // Prefer the dedicated root, then fall back to the overlay, then the body —
  // never throw on a missing node.
  const btn = document.createElement('button');
  btn.className = 'plate press hud-btn sound';
  btn.type = 'button';
  // The next SPACE belongs to the gun, so a click does not take the focus.
  btn.addEventListener('mousedown', (e) => e.preventDefault());

  const root =
    document.getElementById('hud-buttons') ??
    document.getElementById('ui') ??
    document.body;
  root.appendChild(btn);

  function syncIcon(): void {
    btn.replaceChildren(icon(el.muted ? 'mute' : 'sound', 24));
    btn.classList.toggle('yellow', !el.muted);
    btn.classList.toggle('stone', el.muted);
    btn.setAttribute('aria-label', el.muted ? 'Unmute music' : 'Mute music');
  }

  syncIcon();

  function toggleMute(): void {
    el.muted = !el.muted;
    saveMuted(el.muted);
    syncIcon();
  }

  btn.addEventListener('click', toggleMute);

  let started = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) el.pause();
    else if (started) start();
  });

  function start(): void {
    started = true;
    if (failed || document.hidden) return;
    // play() returns a promise that some browsers still reject (autoplay policy,
    // interrupted load). Music is optional, so swallow the rejection.
    const p = el.play() as Promise<void> | undefined;
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        /* ignore — the mute button still lets the player start audio manually */
      });
    }
  }

  return {
    start,
    toggleMute,
    get muted(): boolean {
      return el.muted;
    },
    set muted(value: boolean) {
      el.muted = value;
      syncIcon();
    },
    get quiet(): boolean {
      return el.volume < VOLUME;
    },
    set quiet(value: boolean) {
      el.volume = value ? QUIET_VOLUME : VOLUME;
    },
  };
}
