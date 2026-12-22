/**
 * ui/modal.ts — the full-screen modal shared by the field report and the finale.
 *
 * A native <dialog>, so the browser keeps focus inside, makes the rest of the
 * page inert, closes on Esc and gives focus back. On top of that it pauses the
 * game's input, closes on a press outside the card, and ignores presses for a
 * moment after opening: a player still hammering FIRE must not hit a button
 * that just appeared under their finger.
 */

import type { InputSystem } from '../types';

const PRESS_GUARD_MS = 400;

export interface Modal {
  readonly card: HTMLElement;
  readonly isOpen: boolean;
  open(): void;
  close(): void;
}

export interface ModalOptions {
  className?: string;
  /** Ids of the elements in `html` that name the dialog. */
  labelledBy: string;
  /** Trusted markup of the card. */
  html: string;
}

export function createModal(root: HTMLElement, input: InputSystem, options: ModalOptions): Modal {
  const dialog = document.createElement('dialog');
  dialog.className = 'popup';
  dialog.setAttribute('aria-labelledby', options.labelledBy);
  // autofocus on the card: opening must not focus a button, where the next
  // SPACE of a firing player would press it.
  dialog.innerHTML = `<div class="popup-card" tabindex="-1" autofocus>${options.html}</div>`;
  const card = dialog.firstElementChild as HTMLElement;
  if (options.className) card.classList.add(options.className);
  root.appendChild(dialog);

  let openedAt = 0;
  const guarded = (): boolean => performance.now() - openedAt < PRESS_GUARD_MS;

  function open(): void {
    if (dialog.open) return;
    openedAt = performance.now();
    input.paused = true;
    dialog.showModal();
    card.scrollTop = 0;
  }

  dialog.addEventListener('close', () => {
    input.paused = false;
  });
  dialog.addEventListener('pointerdown', (e) => {
    if (e.target === dialog && !guarded()) dialog.close();
  });
  dialog.addEventListener(
    'click',
    (e) => {
      if (!guarded()) return;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
  // The game's window listeners cancel SPACE and the arrows, which would stop
  // buttons and scrolling from working in here.
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.code === 'Space' && e.target === card) e.preventDefault();
  });

  return {
    card,
    get isOpen() {
      return dialog.open;
    },
    open,
    close: () => dialog.close(),
  };
}
