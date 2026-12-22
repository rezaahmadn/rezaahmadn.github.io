/**
 * ui/popup.ts — the field report: a site's card (PRD §7.2, §8.4).
 *
 * open(poi) shows a picture of the building that was hit, with numbers on the
 * things standing there, a list that says what each one means, and the project
 * itself. Numbers and rows light each other up. The words come from
 * ui/report.ts, the picture and the numbers' places from world/portrait.ts, the
 * dialog behaviour from ui/modal.ts; the sky behind the building is CSS.
 */

import type { InputSystem, PlacedPOI, Popup, PortraitStudio } from '../types';
import { cardButton, cardLink } from './cardButton';
import { icon } from './icons';
import { createModal } from './modal';
import { buildReport, type Report, type ReportAction, type ReportTech } from './report';

const CARD_HTML = `
  <figure class="portrait vista">
    <canvas role="img"></canvas>
    <div class="pins" aria-hidden="true"></div>
    <figcaption class="place-sign plate blue" id="report-place"></figcaption>
  </figure>
  <div class="report-text">
    <h2 id="report-title"></h2>
    <p class="blurb"></p>
    <ol class="clues plate"></ol>
    <div class="tech"></div>
    <div class="actions"></div>
  </div>
`;
const CLOSE_LABEL = 'Keep exploring';
/** A window being resized settles before the picture is taken again. */
const RETAKE_MS = 150;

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

/** The buttons in order. The link is the main action; without one, leaving is. */
function actionElements(action: ReportAction, close: () => void): HTMLElement[] {
  switch (action.kind) {
    case 'link':
      return [cardLink('yellow', action), cardButton('blue', CLOSE_LABEL, close)];
    case 'classified': {
      const plate = element('p', 'classified plate stone');
      plate.append(icon('lock', 20), action.label);
      return [cardButton('yellow', CLOSE_LABEL, close), plate];
    }
    case 'none':
      return [cardButton('yellow', CLOSE_LABEL, close)];
  }
}

function techElements(tech: ReportTech): HTMLElement[] {
  switch (tech.kind) {
    case 'built':
      return [element('p', 'built', tech.text)];
    case 'steps': {
      const steps = element('ol', 'steps');
      steps.append(
        ...tech.steps.map((step, i) => {
          const li = element('li', '', step);
          if (i < tech.steps.length - 1) li.append(icon('right', 16, 3.6));
          return li;
        }),
      );
      return [element('h3', '', tech.label), steps];
    }
    case 'none':
      return [];
  }
}

export function createPopup(input: InputSystem, studio: PortraitStudio): Popup {
  const modal = createModal(mustGet('popup'), input, {
    className: 'report',
    labelledBy: 'report-title report-place',
    html: CARD_HTML,
  });
  const find = <T extends HTMLElement>(selector: string): T => modal.card.querySelector(selector) as T;
  const portraitEl = find('.portrait');
  const canvas = find<HTMLCanvasElement>('.portrait canvas');
  const pinsEl = find('.pins');
  const placeEl = find('.place-sign');
  const titleEl = find('h2');
  const blurbEl = find('.blurb');
  const cluesEl = find('.clues');
  const techEl = find('.tech');
  const actionsEl = find('.actions');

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

  /** The site on the card, its numbers, and the size of its latest picture. */
  let shown: { poi: PlacedPOI; pins: HTMLElement[]; width: number; height: number } | null = null;

  function showClues(clues: Report['clues'], pinned: number): HTMLElement[] {
    const pins = clues.slice(0, pinned).map(({ number }) => {
      const pin = element('span', 'pin num', String(number));
      pin.dataset.clue = String(number);
      pin.style.setProperty('--nth', String(number));
      return pin;
    });
    pinsEl.replaceChildren(...pins);
    cluesEl.hidden = clues.length === 0;
    cluesEl.replaceChildren(
      ...clues.map((clue) => {
        const row = element(clue.number <= pinned ? 'button' : 'div', 'clue');
        if (row instanceof HTMLButtonElement) {
          row.type = 'button';
          row.dataset.clue = String(clue.number);
        }
        row.append(
          element('span', 'num', String(clue.number)),
          element('span', 'clue-thing', clue.thing),
          element('span', 'clue-meaning', clue.meaning),
        );
        const li = document.createElement('li');
        li.append(row);
        return li;
      }),
    );
    return pins;
  }

  /** Takes the picture to fit its window on the card, which must be laid out. */
  function takePicture(): void {
    const { clientWidth: width, clientHeight: height } = portraitEl;
    if (!shown || width === 0 || height === 0) return;
    const taken = { ...shown, width, height };
    shown = taken;
    const { pins, image } = studio.shoot(taken.poi, { width, height, number: taken.pins[0]?.offsetWidth ?? 0 });
    taken.pins.forEach((pin, i) => {
      pin.style.left = `${pins[i].x * 100}%`;
      pin.style.top = `${pins[i].y * 100}%`;
    });
    image.then(
      (pixels) => {
        if (shown !== taken) return;
        canvas.width = pixels.width;
        canvas.height = pixels.height;
        canvas.getContext('2d')?.putImageData(pixels, 0, 0);
      },
      (err) => console.warn('[popup] no portrait:', err),
    );
  }

  let retake = 0;
  new ResizeObserver(() => {
    window.clearTimeout(retake);
    retake = window.setTimeout(() => {
      if (shown?.width !== portraitEl.clientWidth || shown.height !== portraitEl.clientHeight) takePicture();
    }, RETAKE_MS);
  }).observe(portraitEl);

  function open(poi: PlacedPOI): void {
    const report = buildReport(poi.site);
    picked = 0;

    placeEl.textContent = report.place;
    placeEl.hidden = report.place === '';
    titleEl.textContent = report.title;
    blurbEl.textContent = report.blurb;
    const tech = techElements(report.tech);
    techEl.hidden = tech.length === 0;
    techEl.replaceChildren(...tech);
    actionsEl.replaceChildren(...actionElements(report.action, modal.close));
    canvas.setAttribute('aria-label', report.pictureAlt);
    canvas.width = canvas.height = 1; // empty until the picture arrives
    // A building may report fewer clue points than its list has: those clues
    // keep their row and get no number on the picture.
    const pins = showClues(report.clues, poi.clues.length);
    shown = { poi, pins, width: 0, height: 0 };

    modal.open();
    takePicture();
  }

  return {
    open,
    close: modal.close,
    get isOpen() {
      return modal.isOpen;
    },
  };
}
