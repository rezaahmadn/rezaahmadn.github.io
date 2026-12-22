/**
 * ui/radio.ts — Commander Reza's radio.
 *
 * say(text, about): queued, non-blocking transmission toast (bottom-center,
 * above the seed chip): a header that names the building the line is about, and
 * a typewriter body. One toast at a time; auto-dismisses a few seconds after the
 * text completes; never pauses input.
 *
 * finale(): the one modal moment, an input-pausing radio card in the popup's
 * style, shown when every site has been visited, with contact and resume links.
 */

import type { InputSystem, RadioSystem } from '../types';
import { EMAIL_URL, FIRST_NAME, LINKEDIN_URL, RESUME_LABEL, RESUME_URL } from '../data/profile';
import { createModal } from './modal';

const SENDER = `Commander ${FIRST_NAME}`;
const TYPE_CPS = 45; // typewriter chars/second
const HOLD_MS = 5500; // toast lifetime after the text completes
const FADE_MS = 250;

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
  toast.className = 'radio hidden';
  toast.innerHTML = `
    <div class="radio-head"></div>
    <div class="radio-body"></div>
  `;
  const head = toast.querySelector('.radio-head') as HTMLElement;
  const body = toast.querySelector('.radio-body') as HTMLElement;
  root.appendChild(toast);

  const queue: Array<{ text: string; about: string }> = [];
  let current: string | null = null; // full text of the toast on screen
  let typing = 0; // interval id (0 = not typing)
  let holdTimer = 0;
  let fadeTimer = 0;

  function showNext(): void {
    const next = queue.shift();
    if (next === undefined) {
      current = null;
      return;
    }
    const { text } = next;
    current = text;
    head.textContent = `${SENDER} · ${next.about}`;

    window.clearTimeout(fadeTimer);
    toast.classList.remove('hidden');
    body.textContent = '';

    let i = 0;
    typing = window.setInterval(() => {
      i++;
      body.textContent = text.slice(0, i);
      if (i >= text.length) {
        window.clearInterval(typing);
        typing = 0;
        holdTimer = window.setTimeout(dismiss, HOLD_MS);
      }
    }, 1000 / TYPE_CPS);
  }

  function dismiss(): void {
    window.clearInterval(typing);
    window.clearTimeout(holdTimer);
    typing = 0;
    toast.classList.add('hidden');
    fadeTimer = window.setTimeout(showNext, FADE_MS);
  }

  function say(text: string, about: string): void {
    queue.push({ text, about });
    if (current === null) showNext();
  }

  // Tapping the toast: skip typing to the full text, or dismiss if complete.
  toast.addEventListener('pointerdown', () => {
    if (current === null) return;
    if (typing !== 0) {
      window.clearInterval(typing);
      typing = 0;
      body.textContent = current;
      holdTimer = window.setTimeout(dismiss, HOLD_MS);
    } else {
      dismiss();
    }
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

  return { say, finale };
}
