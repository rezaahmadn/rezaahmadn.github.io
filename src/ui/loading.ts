/**
 * ui/loading.ts — start screen (PRD §8.1).
 *
 * Over a picture of the real game (already in index.html, so it shows before
 * this script runs): the title in bricks, a plate with name, role and stack, two
 * choices and the contact links. While assets load, a progress bar stands where
 * "Press start" will be; everything else works from the first moment.
 *
 * The pixel tank is a menu cursor, as in the 8-bit game: it points at the
 * focused or hovered choice, and the up and down arrows move it.
 *
 * hide() plays a Battle City-style stage wipe: gray curtains close over the
 * start screen, a "STAGE 1" card shows, then the curtains open onto the world.
 * (The name PLAYER 2 and this transition are an homage to Battle City on the
 * NES — the game behind this site's whole tank idea.)
 */

import type { LoadingUI } from '../types';
import {
  EMAIL_URL,
  GITHUB_URL,
  LINKEDIN_URL,
  NAME,
  RESUME_LABEL,
  RESUME_URL,
  ROLE,
  STACK,
} from '../data/profile';
import { brickWord, sprite } from './pixels';

const TITLE = 'PLAYER 2';
/** Lines break between technologies, not inside one. */
const TAGLINE = `${ROLE}. ${STACK.replace(/ /g, '\u00a0').replace(/\u00a0·\u00a0/g, ', ')}`;
const START_LABEL = 'Press start';
const CLASSIC_LABEL = 'Just the facts';
const CLASSIC_HREF = 'classic.html';
const STAGE_TEXT = 'STAGE 1';
const CURTAIN_CLOSE_MS = 350;
const STAGE_HOLD_MS = 700;
const CURTAIN_OPEN_MS = 450;
const LINKS: Array<{ label: string; href: string; newTab: boolean }> = [
  { label: 'LinkedIn', href: LINKEDIN_URL, newTab: true },
  { label: 'GitHub', href: GITHUB_URL, newTab: true },
  { label: 'Email', href: EMAIL_URL, newTab: false },
  { label: RESUME_LABEL, href: RESUME_URL, newTab: true },
];

function mustGet(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[loading] missing #${id} root element`);
  return el;
}

export function createLoading(): LoadingUI {
  const root = mustGet('loading');

  const wrap = document.createElement('div');
  wrap.className = 'loading';
  wrap.innerHTML = `
    <h1></h1>
    <div class="who-plate plate green">
      <p class="name"></p>
      <p class="tagline"></p>
    </div>
    <div class="choices">
      <div class="progress plate stone" role="progressbar" aria-label="Loading">
        <div class="bar"><span></span></div>
        <div class="progress-text"></div>
      </div>
      <button class="choice start plate press yellow" type="button"></button>
      <a class="choice facts plate press blue"></a>
    </div>
    <nav class="load-links plate" aria-label="Contact"></nav>
  `;

  // One line of bricks where it fits, two where it does not: CSS shows one.
  const title = wrap.querySelector('h1') as HTMLElement;
  title.setAttribute('aria-label', TITLE);
  const lines = (name: string, words: string[]): HTMLElement => {
    const el = document.createElement('span');
    el.className = name;
    el.append(...words.map(brickWord));
    return el;
  };
  title.append(lines('title-wide', [TITLE]), lines('title-tall', TITLE.split(' ')));

  (wrap.querySelector('.name') as HTMLElement).textContent = NAME;
  (wrap.querySelector('.tagline') as HTMLElement).textContent = TAGLINE;

  const linksEl = wrap.querySelector('.load-links') as HTMLElement;
  for (const l of LINKS) {
    const a = document.createElement('a');
    a.textContent = l.label;
    a.href = l.href;
    if (l.newTab) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
    linksEl.appendChild(a);
  }

  const progress = wrap.querySelector('.progress') as HTMLElement;
  const fill = wrap.querySelector('.bar > span') as HTMLElement;
  const progressText = wrap.querySelector('.progress-text') as HTMLElement;
  const startBtn = wrap.querySelector('.start') as HTMLButtonElement;
  const factsLink = wrap.querySelector('.facts') as HTMLAnchorElement;
  startBtn.textContent = START_LABEL;
  factsLink.textContent = CLASSIC_LABEL;
  factsLink.href = CLASSIC_HREF;

  // The cursor lives inside the choice it points at.
  const choices: readonly HTMLElement[] = [startBtn, factsLink];
  const cursor = sprite('tank', 5);
  cursor.classList.add('cursor');
  let chosen: HTMLElement = startBtn;
  function choose(el: HTMLElement): void {
    if (el.contains(cursor)) return;
    chosen = el;
    cursor.classList.remove('arriving');
    el.prepend(cursor);
  }
  choose(startBtn);
  for (const el of choices) {
    el.addEventListener('focus', () => choose(el));
    el.addEventListener('pointerenter', () => {
      // Focus follows, so that Enter always goes where the tank points.
      if (choices.includes(document.activeElement as HTMLElement)) el.focus();
      choose(el);
    });
  }

  root.appendChild(wrap);

  function setProgress(p: number, label?: string): void {
    const percent = Math.round(Math.max(0, Math.min(1, p)) * 100);
    fill.style.width = `${percent}%`;
    progress.setAttribute('aria-valuenow', String(percent));
    progressText.textContent = label ?? `Deploying tank... ${percent}%`;
  }
  setProgress(0);

  function waitForEnter(): Promise<void> {
    wrap.classList.add('ready');
    cursor.classList.add('arriving');

    return new Promise<void>((resolve) => {
      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', onKey);
        resolve();
      };
      const onKey = (e: KeyboardEvent): void => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          choices[e.key === 'ArrowUp' ? 0 : 1].focus();
          return;
        }
        // Enter presses what has the focus; with no focus, what the tank points at.
        if (e.key === 'Enter' && !wrap.contains(document.activeElement)) {
          e.preventDefault();
          chosen.click();
          return;
        }
        // Let keyboard users Tab/activate the links without launching the game.
        if (e.key === 'Tab' || e.key === 'Shift' || e.key === 'Enter') return;
        finish();
      };
      // Start button + most keys. (Clicks elsewhere do nothing — the facts and
      // contact links must stay ordinary navigations.)
      startBtn.addEventListener('click', finish);
      window.addEventListener('keydown', onKey);
    });
  }

  // Battle City stage wipe. hide() closes NES-gray curtains over the start
  // screen and shows the STAGE card, resolving once the screen is covered so
  // main.ts can build the world underneath (like an NES loading a stage);
  // reveal() then opens the curtains onto the finished world, enforcing a
  // minimum card hold so the homage always reads even on instant builds.
  const curtainTop = document.createElement('div');
  curtainTop.className = 'curtain curtain-top';
  const curtainBottom = document.createElement('div');
  curtainBottom.className = 'curtain curtain-bottom';
  const stageCard = document.createElement('div');
  stageCard.className = 'stage-card';
  stageCard.textContent = STAGE_TEXT;
  let coveredAt = 0; // performance.now() when the curtains finished closing

  function hide(): Promise<void> {
    root.appendChild(curtainTop);
    root.appendChild(curtainBottom);
    root.appendChild(stageCard);

    return new Promise<void>((resolve) => {
      // Next frame → transition to closed (needs one painted frame first).
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          curtainTop.classList.add('closed');
          curtainBottom.classList.add('closed');
          window.setTimeout(() => {
            // Curtains shut: show the stage card, drop the start screen beneath.
            stageCard.classList.add('show');
            root.querySelector('.start-ground')?.remove();
            wrap.remove();
            coveredAt = performance.now();
            resolve();
          }, CURTAIN_CLOSE_MS);
        });
      });
    });
  }

  function reveal(): void {
    const heldFor = performance.now() - coveredAt;
    const wait = Math.max(0, STAGE_HOLD_MS - heldFor);
    window.setTimeout(() => {
      stageCard.classList.remove('show');
      curtainTop.classList.remove('closed');
      curtainBottom.classList.remove('closed');
      window.setTimeout(() => {
        curtainTop.remove();
        curtainBottom.remove();
        stageCard.remove();
      }, CURTAIN_OPEN_MS + 100);
    }, wait);
  }

  return { setProgress, waitForEnter, hide, reveal };
}
