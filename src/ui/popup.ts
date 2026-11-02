/**
 * ui/popup.ts — site popup card (PRD §7.2, §8.4).
 *
 * open(site) fills title / blurb / chips / [Deploy to project →] (a real
 * <a target="_blank" rel="noopener"> to site.url) / [Keep exploring].
 * Projects read as a FIELD REPORT (no url → CLASSIFIED); landmarks as INTEL,
 * with their own chip heading and link label (and no CLASSIFIED stamp).
 * Footer: "— transmission ends —". Sets input.paused=true while open;
 * Esc or click-outside closes (input.paused=false). Enter animation (scale
 * .95→1 + fade, 150ms) is driven by the .open class in style.css.
 */

import type { InputSystem, Popup } from '../types';
import type { Site } from '../data/sites';

const KICKER_TEXT = 'FIELD REPORT';
const LANDMARK_KICKER_TEXT = 'INTEL';
const FOOTER_TEXT = '— transmission ends —';
const VISIT_LABEL = 'Deploy to project →';
const CLOSE_LABEL = 'Keep exploring';
const SITREP_LABEL = 'SITREP';
const ARMAMENT_LABEL = 'ARMAMENT';

function mustGet(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[popup] missing #${id} root element`);
  return el;
}

export function createPopup(input: InputSystem): Popup {
  const root = mustGet('popup');

  const container = document.createElement('div');
  container.className = 'popup';
  container.innerHTML = `
    <div class="backdrop"></div>
    <div class="popup-card" role="dialog" aria-modal="true">
      <div class="kicker"></div>
      <h2></h2>
      <div class="sec-label sitrep"></div>
      <p class="blurb"></p>
      <div class="sec-label armament"></div>
      <div class="chips"></div>
      <div class="actions">
        <a class="btn primary" target="_blank" rel="noopener"></a>
        <span class="btn classified">⛔ CLASSIFIED</span>
        <button class="btn ghost" type="button"></button>
      </div>
      <div class="footer"></div>
    </div>
  `;
  (container.querySelector('.sec-label.sitrep') as HTMLElement).textContent = SITREP_LABEL;

  const backdrop = container.querySelector('.backdrop') as HTMLElement;
  const kickerEl = container.querySelector('.kicker') as HTMLElement;
  const chipsLabelEl = container.querySelector('.sec-label.armament') as HTMLElement;
  const card = container.querySelector('.popup-card') as HTMLElement;
  const titleEl = container.querySelector('h2') as HTMLElement;
  const blurbEl = container.querySelector('.blurb') as HTMLElement;
  const chipsEl = container.querySelector('.chips') as HTMLElement;
  const visitEl = container.querySelector('.btn.primary') as HTMLAnchorElement;
  const classifiedEl = container.querySelector('.btn.classified') as HTMLElement;
  const closeEl = container.querySelector('.btn.ghost') as HTMLButtonElement;
  const footerEl = container.querySelector('.footer') as HTMLElement;

  closeEl.textContent = CLOSE_LABEL;
  footerEl.textContent = FOOTER_TEXT;

  root.appendChild(container);

  const api: Popup = { isOpen: false, open, close };

  function open(site: Site): void {
    const isProject = site.kind === 'project';
    kickerEl.textContent = isProject ? KICKER_TEXT : LANDMARK_KICKER_TEXT;
    titleEl.textContent = site.title;
    blurbEl.textContent = site.blurb;

    // No url → a project is CLASSIFIED (internal work with nothing public);
    // a landmark simply has no link.
    visitEl.style.display = site.url ? '' : 'none';
    classifiedEl.style.display = !site.url && isProject ? '' : 'none';
    if (site.url) {
      visitEl.href = site.url;
      visitEl.textContent = site.ctaLabel ?? VISIT_LABEL;
      // mailto: opens the mail app; only web links get a new tab.
      if (site.url.startsWith('mailto:')) {
        visitEl.removeAttribute('target');
      } else {
        visitEl.target = '_blank';
      }
    }

    chipsLabelEl.textContent = site.chipsLabel ?? ARMAMENT_LABEL;
    chipsLabelEl.style.display = site.tech.length > 0 ? '' : 'none';
    chipsEl.style.display = site.tech.length > 0 ? '' : 'none';
    chipsEl.replaceChildren();
    for (const t of site.tech) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = t;
      chipsEl.appendChild(chip);
    }

    container.classList.add('open');
    api.isOpen = true;
    input.paused = true;
    card.scrollTop = 0;
  }

  function close(): void {
    if (!api.isOpen) return;
    container.classList.remove('open');
    api.isOpen = false;
    input.paused = false;
  }

  // Click outside the card (backdrop or padding area) closes.
  container.addEventListener('pointerdown', (e) => {
    if (!api.isOpen) return;
    if (e.target === container || e.target === backdrop) close();
  });
  closeEl.addEventListener('click', close);

  // Esc closes (allowed even though input is paused).
  window.addEventListener('keydown', (e) => {
    if (api.isOpen && e.key === 'Escape') close();
  });

  return api;
}
