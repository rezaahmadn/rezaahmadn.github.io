/**
 * ui/pause.ts — the pause menu and its button (PRD §8.6).
 *
 * Esc, the button beside the sound button, and leaving the tab while playing open
 * it; Esc, "Resume game" and a press outside the plate close it. It never opens
 * over a card, and the key that closes a card does not open it. While `isOpen`
 * main.ts lets no time pass in the world.
 */

import type { AudioController } from '../audio';
import type { InputSystem } from '../types';
import { controlKeys } from './hud';
import { icon, type IconName } from './icons';
import { createMenuCursor } from './menuCursor';
import { createModal } from './modal';

const RESUME_PAGE_HREF = './';

export interface PauseMenu {
  readonly isOpen: boolean;
}

function button(className: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `plate press ${className}`;
  return el;
}

function entry(face: 'yellow' | 'blue', name: IconName, label: string | Text, onClick: () => void): HTMLButtonElement {
  const el = button(`entry ${face}`);
  el.append(label, icon(name));
  el.addEventListener('click', onClick);
  return el;
}

export function createPauseMenu(input: InputSystem, audio: AudioController): PauseMenu {
  const popupRoot = document.getElementById('popup');
  const buttonRoot = document.getElementById('hud-buttons');
  if (!popupRoot || !buttonRoot) throw new Error('[pause] missing #popup or #hud-buttons root element');

  const modal = createModal(popupRoot, input, {
    className: 'pause',
    face: 'cream',
    labelledBy: 'pause-title',
    html: `
      <h2 id="pause-title">Paused</h2>
      <div class="entries"></div>
      <div class="pause-keys plate blue" id="pause-keys" hidden></div>
    `,
    onClose: () => (audio.quiet = false),
  });
  const entriesEl = modal.card.querySelector('.entries') as HTMLElement;
  const keysEl = modal.card.querySelector('.pause-keys') as HTMLElement;

  const resume = entry('yellow', 'play', 'Resume game', modal.close);
  const controls = entry('blue', 'keys', 'Controls', () => showKeys(keysEl.hidden));
  controls.setAttribute('aria-controls', keysEl.id);
  const soundLabel = new Text();
  const sound = entry('blue', 'sound', soundLabel, () => {
    audio.toggleMute();
    syncSound();
  });
  const title = entry('blue', 'left', 'Title screen', () => window.location.reload());
  const page = entry('blue', 'page', 'Read my résumé', () => window.location.assign(RESUME_PAGE_HREF));
  const entries = [resume, controls, sound, title, page];
  entriesEl.append(...entries);
  const cursor = createMenuCursor(entries);

  function showKeys(open: boolean): void {
    keysEl.hidden = !open;
    controls.setAttribute('aria-expanded', String(open));
    if (open) {
      keysEl.replaceChildren(controlKeys(input.isTouch));
      keysEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function syncSound(): void {
    soundLabel.data = `Sound: ${audio.muted ? 'off' : 'on'}`;
    sound.lastElementChild?.replaceWith(icon(audio.muted ? 'mute' : 'sound'));
  }

  function open(): void {
    if (input.paused) return; // a card is open
    showKeys(false);
    syncSound();
    audio.quiet = true;
    modal.open();
    cursor.focus(resume);
  }

  modal.card.addEventListener('keydown', (e) => {
    // The Esc that opened the menu, still held, must not close it.
    if (e.code === 'Escape' && e.repeat) e.preventDefault();
    cursor.onKey(e);
  });

  const pauseBtn = button('yellow hud-btn');
  pauseBtn.setAttribute('aria-label', 'Pause menu');
  pauseBtn.append(icon('pause', 24));
  // The next SPACE belongs to the gun, so a click does not take the focus.
  pauseBtn.addEventListener('mousedown', (e) => e.preventDefault());
  pauseBtn.addEventListener('click', open);
  buttonRoot.appendChild(pauseBtn);

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || input.paused) return;
    e.preventDefault(); // or the browser would close the menu with the same press
    open();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) open();
  });

  return {
    get isOpen() {
      return modal.isOpen;
    },
  };
}
