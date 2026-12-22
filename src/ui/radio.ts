/**
 * ui/radio.ts — Commander Reza's radio.
 *
 * update(dt, call, open): a non-blocking toast (bottom-center) about the site
 * the tank is at: the commander's picture, his name, the building's name and a
 * typewriter line. What is on the air when is decided by ui/transmission.ts.
 *
 * warn(company): the hold-fire warning above the toast (ui/holdFire.ts).
 *
 * finale(): the one modal moment, an input-pausing radio card in the popup's
 * style, shown when every site has been visited, with contact and resume links.
 */

import type { InputSystem, RadioCall, RadioSystem } from '../types';
import { EMAIL_URL, FIRST_NAME, LINKEDIN_URL, RESUME_LABEL, RESUME_URL } from '../data/profile';
import { createHoldFire } from './holdFire';
import { createModal } from './modal';
import { sprite } from './pixels';
import { createTransmission, type OnAir } from './transmission';
import { showTyped } from './typewriter';

const SENDER = `Commander ${FIRST_NAME}`;

const FINALE_TEXT =
  `*bzzt* That's every site in the sector, soldier. Tour complete. If you like what you've seen, open a channel. Commander ${FIRST_NAME}, out.`;

function mustGet(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[radio] missing #${id} root element`);
  return el;
}

export function createRadio(input: InputSystem): RadioSystem {
  const root = mustGet('radio');

  // --- Transmission toast ----------------------------------------------------
  const toast = document.createElement('div');
  toast.className = 'radio plate hidden';
  toast.innerHTML = `
    <div class="radio-text">
      <div class="radio-head"><b class="commander-name"></b> <span class="radio-about"></span></div>
      <div class="radio-body"></div>
    </div>
  `;
  toast.prepend(sprite('commander', 5));
  (toast.querySelector('.commander-name') as HTMLElement).textContent = SENDER;
  const about = toast.querySelector('.radio-about') as HTMLElement;
  const body = toast.querySelector('.radio-body') as HTMLElement;
  const comms = document.createElement('div');
  comms.className = 'comms';
  root.appendChild(comms);
  const holdFire = createHoldFire(comms);
  comms.appendChild(toast);

  const transmission = createTransmission();
  let shown: OnAir | null = null;
  let shownChars = 0;

  function render(): void {
    const { onAir } = transmission;
    const typed = onAir?.typed ?? 0;
    if (onAir === shown && typed === shownChars) return;
    if (onAir !== shown) toast.classList.toggle('hidden', !onAir);
    // A line that ended keeps its words while the toast fades out.
    if (onAir) {
      if (onAir !== shown) about.textContent = onAir.about;
      showTyped(body, onAir.text, typed);
    }
    shown = onAir;
    shownChars = typed;
  }

  function update(dt: number, call: RadioCall | null, open: boolean): void {
    transmission.update(dt, call, open);
    render();
  }

  toast.addEventListener('pointerdown', () => {
    transmission.tap();
    render();
  });

  // --- Finale card -----------------------------------------------------------
  let finaleShown = false;

  function finale(): void {
    if (finaleShown) return;
    finaleShown = true;

    const modal = createModal(root, input, {
      labelledBy: 'finale-title',
      html: `
        <h2 id="finale-title">Tour complete</h2>
        <p class="blurb"></p>
        <div class="actions">
          <a class="btn primary"></a>
          <a class="btn ghost link"></a>
          <a class="btn ghost resume"></a>
          <button class="btn ghost" type="button"></button>
        </div>
        <p class="footer">End of transmission</p>
      `,
    });
    const container = modal.card;
    (container.querySelector('.blurb') as HTMLElement).textContent = FINALE_TEXT;
    const emailBtn = container.querySelector('.btn.primary') as HTMLAnchorElement;
    emailBtn.textContent = '✉ Open a channel';
    emailBtn.href = EMAIL_URL;
    const liBtn = container.querySelector('.btn.ghost.link') as HTMLAnchorElement;
    liBtn.textContent = 'LinkedIn';
    liBtn.href = LINKEDIN_URL;
    liBtn.target = '_blank';
    liBtn.rel = 'noopener';
    const resumeBtn = container.querySelector('.btn.ghost.resume') as HTMLAnchorElement;
    resumeBtn.textContent = RESUME_LABEL;
    resumeBtn.href = RESUME_URL;
    resumeBtn.target = '_blank';
    resumeBtn.rel = 'noopener';
    const closeBtn = container.querySelector('button.btn.ghost') as HTMLButtonElement;
    closeBtn.textContent = 'Keep roaming';

    closeBtn.addEventListener('click', modal.close);
    modal.open();
  }

  return { update, warn: holdFire.warn, finale };
}
