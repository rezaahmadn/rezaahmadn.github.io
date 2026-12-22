/**
 * ui/popup.ts — the field report: a site's card (PRD §7.2, §8.4).
 *
 * open(poi) shows a portrait of the building that was hit, with numbered pins on
 * the things standing there, a list that says what each one means, and the
 * project itself. Pins and rows share numbers and highlight each other. The
 * words come from ui/report.ts, the picture and pin positions from
 * world/portrait.ts, the dialog behaviour from ui/modal.ts.
 */

import type { InputSystem, PlacedPOI, Popup, PortraitStudio } from '../types';
import { buildReport, type Report, type ReportAction } from './report';
import { createModal } from './modal';

const CARD_HTML = `
  <div class="report-site">
    <figure class="portrait">
      <canvas role="img"></canvas>
      <div class="pins" aria-hidden="true"></div>
    </figure>
    <section class="on-site">
      <h3 class="sec-label">On site</h3>
      <ol class="clues"></ol>
    </section>
  </div>
  <div class="report-text">
    <header class="report-head">
      <p class="kicker" id="report-kicker"></p>
      <h2 id="report-title"></h2>
      <p class="blurb"></p>
    </header>
    <section class="report-tech">
      <h3 class="sec-label"></h3>
      <ul class="chips"></ul>
    </section>
    <div class="actions"></div>
    <p class="footer">End of transmission</p>
  </div>
`;
const CLOSE_LABEL = 'Keep exploring';

function mustGet(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[popup] missing #${id} root element`);
  return el;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function actionElement(action: ReportAction): HTMLElement | null {
  switch (action.kind) {
    case 'link': {
      const a = element('a', 'btn primary', action.label);
      a.href = action.href;
      if (action.newTab) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
      return a;
    }
    case 'classified':
      return element('span', 'btn classified', action.label);
    case 'none':
      return null;
  }
}

export function createPopup(input: InputSystem, studio: PortraitStudio): Popup {
  const modal = createModal(mustGet('popup'), input, {
    className: 'report',
    labelledBy: 'report-kicker report-title',
    html: CARD_HTML,
  });
  const find = <T extends HTMLElement>(selector: string): T => modal.card.querySelector(selector) as T;
  const canvas = find<HTMLCanvasElement>('.portrait canvas');
  const pinsEl = find('.pins');
  const onSiteEl = find('.on-site');
  const cluesEl = find('.clues');
  const kickerEl = find('.kicker');
  const titleEl = find('h2');
  const blurbEl = find('.blurb');
  const techEl = find('.report-tech');
  const chipsLabelEl = find('.report-tech .sec-label');
  const chipsEl = find('.chips');
  const actionsEl = find('.actions');

  const closeEl = element('button', 'btn ghost', CLOSE_LABEL);
  closeEl.type = 'button';
  closeEl.addEventListener('click', modal.close);

  canvas.width = studio.width;
  canvas.height = studio.height;
  const ink = canvas.getContext('2d');

  // The clue the reader picked stays lit; hovering or focusing previews another.
  let picked = 0;

  function highlight(number: number): void {
    for (const el of modal.card.querySelectorAll<HTMLElement>('[data-clue]')) {
      el.classList.toggle('on', number > 0 && el.dataset.clue === String(number));
    }
  }

  function clueNumber(e: Event): number {
    const el = (e.target as Element).closest<HTMLElement>('[data-clue]');
    return Number(el?.dataset.clue ?? 0);
  }

  for (const area of [pinsEl, cluesEl]) {
    area.addEventListener('pointerover', (e) => highlight(clueNumber(e) || picked));
    area.addEventListener('pointerleave', () => highlight(picked));
    area.addEventListener('focusin', (e) => highlight(clueNumber(e)));
    area.addEventListener('focusout', () => highlight(picked));
    area.addEventListener('click', (e) => {
      const number = clueNumber(e);
      if (number === 0) return;
      picked = number;
      highlight(picked);
    });
  }

  function showPortrait(poi: PlacedPOI, report: Report): void {
    canvas.setAttribute('aria-label', report.portraitAlt);
    ink?.clearRect(0, 0, canvas.width, canvas.height);
    const { pins, image } = studio.shoot(poi);
    // A building may report fewer clue points than its list has: those clues
    // keep their row and get no pin.
    const pinned = pins.slice(0, report.clues.length);

    pinsEl.replaceChildren(
      ...pinned.map((p, i) => {
        const pin = element('span', 'pin', String(i + 1));
        pin.dataset.clue = String(i + 1);
        pin.style.left = `${p.x * 100}%`;
        pin.style.top = `${p.y * 100}%`;
        return pin;
      }),
    );
    onSiteEl.hidden = report.clues.length === 0;
    cluesEl.replaceChildren(
      ...report.clues.map((clue) => {
        const row = element(clue.number <= pinned.length ? 'button' : 'div', 'clue');
        if (row instanceof HTMLButtonElement) {
          row.type = 'button';
          row.dataset.clue = String(clue.number);
        }
        row.append(
          element('span', 'clue-number', String(clue.number)),
          element('span', 'clue-thing', clue.thing),
          element('span', 'clue-meaning', clue.meaning),
        );
        const li = document.createElement('li');
        li.append(row);
        return li;
      }),
    );

    image.then(
      (pixels) => {
        if (shown === poi) ink?.putImageData(pixels, 0, 0);
      },
      (err) => console.warn('[popup] no portrait:', err),
    );
  }

  let shown: PlacedPOI | null = null;

  function open(poi: PlacedPOI): void {
    const report = buildReport(poi.site);
    shown = poi;
    picked = 0;

    kickerEl.textContent = report.kicker;
    titleEl.textContent = report.title;
    blurbEl.textContent = report.blurb;
    techEl.hidden = report.chips.length === 0;
    chipsLabelEl.textContent = report.chipsLabel;
    chipsEl.replaceChildren(...report.chips.map((t) => element('li', 'chip', t)));
    const action = actionElement(report.action);
    actionsEl.replaceChildren(...(action ? [action, closeEl] : [closeEl]));
    showPortrait(poi, report);

    modal.open();
  }

  return {
    open,
    close: modal.close,
    get isOpen() {
      return modal.isOpen;
    },
  };
}
