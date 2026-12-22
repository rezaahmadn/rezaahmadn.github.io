/**
 * ui/modal.ts — the full-screen modal shared by the field report, the finale and
 * the pause menu.
 *
 * A native <dialog>, so the browser keeps focus inside, makes the rest of the
 * page inert, closes on Esc and gives focus back. On top of that it pauses the
 * game's input, closes on a click outside the card, and ignores presses for a
 * moment after opening: a player still hammering FIRE must not hit a button
 * that just appeared under their finger.
 *
 * iOS before 15.4 does not know <dialog>. There the same element covers the page
 * by CSS alone, and this file does the closing.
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
  /** Colour of the card's plate; green unless given. */
  face?: 'green' | 'cream';
  /** Ids of the elements in `html` that name the dialog, in reading order. */
  labelledBy: string;
  /** Trusted markup of the card. */
  html: string;
  onClose?(): void;
}

export function createModal(root: HTMLElement, input: InputSystem, options: ModalOptions): Modal {
  const dialog = document.createElement('dialog');
  dialog.className = 'popup';
  dialog.setAttribute('aria-labelledby', options.labelledBy);
  // The plate stands still and its content scrolls, or the text would slide over
  // the plate's rim. autofocus on the content: opening must not focus a button,
  // where the next SPACE of a firing player would press it.
  dialog.innerHTML = `
    <div class="popup-card plate ${options.face ?? 'green'}">
      <div class="popup-content" tabindex="-1" autofocus>${options.html}</div>
    </div>`;
  const card = dialog.firstElementChild as HTMLElement;
  const content = card.firstElementChild as HTMLElement;
  if (options.className) card.classList.add(options.className);
  root.appendChild(dialog);
  const native = typeof dialog.showModal === 'function';
  if (!native) {
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
  }
  const isOpen = (): boolean => dialog.hasAttribute('open');

  let openedAt = 0;
  const guarded = (): boolean => performance.now() - openedAt < PRESS_GUARD_MS;

  function open(): void {
    if (isOpen()) return;
    openedAt = performance.now();
    input.paused = true;
    if (native) {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
      content.focus();
    }
    content.scrollTop = 0;
  }

  function close(): void {
    if (native) {
      dialog.close();
    } else if (isOpen()) {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    }
  }

  dialog.addEventListener('close', () => {
    input.paused = false;
    options.onClose?.();
  });
  // Close on the click, the last event of a tap: after an earlier one the click
  // would land on whatever is under the dialog. A drag that only ends outside the
  // card is no click outside it.
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = e.target === dialog && !guarded();
  });
  dialog.addEventListener(
    'click',
    (e) => {
      if (guarded()) {
        e.preventDefault();
        e.stopPropagation();
      } else if (e.target === dialog && pressedOutside) {
        close();
      }
    },
    { capture: true },
  );
  // The game's window listeners cancel SPACE and the arrows, which would stop
  // buttons and scrolling from working in here.
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.code === 'Space' && e.target === content) e.preventDefault();
    if (e.code === 'Escape' && !native) close();
  });

  return {
    card,
    get isOpen() {
      return isOpen();
    },
    open,
    close,
  };
}
