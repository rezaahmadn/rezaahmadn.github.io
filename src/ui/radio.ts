/**
 * ui/radio.ts — Commander Reza's radio.
 *
 * update(dt, call, open): a non-blocking toast (bottom-center) about the site
 * the tank is at: the commander's picture, his name, the building's name and a
 * typewriter line. What is on the air when is decided by ui/transmission.ts.
 * Touch phones do not show it (styles/comms.css).
 *
 * warn(company): the hold-fire warning above the toast (ui/holdFire.ts).
 *
 * finale(): the one modal moment, an input-pausing card in the field report's
 * style, shown when every site has been visited: a village with one lit house per
 * site, the commander's thanks, and the contact and resume links.
 */

import type { InputSystem, RadioCall, RadioSystem } from '../types';
import { EMAIL_URL, FIRST_NAME, LINKEDIN_URL, RESUME_LABEL, RESUME_URL } from '../data/profile';
import { getGameSites } from '../data/sites';
import { cardButton, cardLink } from './cardButton';
import { closeButton } from './closeButton';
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

  toast.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button')) return;
    transmission.tap();
    render();
  });
  toast.appendChild(
    closeButton('Close the message', () => {
      transmission.dismiss();
      render();
    }),
  );

  // --- Finale card -----------------------------------------------------------
  let finaleShown = false;

  function finale(): void {
    if (finaleShown) return;
    finaleShown = true;

    const modal = createModal(root, input, {
      className: 'finale',
      labelledBy: 'finale-title',
      html: `
        <div class="village vista" aria-hidden="true"></div>
        <h2 id="finale-title">Tour complete</h2>
        <div class="message plate"><p></p></div>
        <div class="actions"></div>
      `,
    });
    const find = (selector: string): HTMLElement => modal.card.querySelector(selector) as HTMLElement;
    const tank = sprite('tank', 4);
    tank.classList.add('tank');
    find('.village').append(
      ...getGameSites().map((_, i) => {
        const house = sprite('house', 5);
        house.classList.add('house');
        house.style.setProperty('--nth', String(i));
        return house;
      }),
      tank,
    );
    find('.message').prepend(sprite('commander', 5));
    find('.message p').textContent = FINALE_TEXT;
    find('.actions').append(
      cardLink('yellow', { label: 'Open a channel', href: EMAIL_URL, newTab: false, icon: 'mail' }),
      cardLink('blue', { label: 'LinkedIn', href: LINKEDIN_URL, newTab: true }),
      cardLink('blue', { label: RESUME_LABEL, href: RESUME_URL, newTab: true, icon: 'page' }),
      cardButton('blue', 'Keep roaming', modal.close),
    );
    modal.open();
  }

  return { update, warn: holdFire.warn, finale };
}
