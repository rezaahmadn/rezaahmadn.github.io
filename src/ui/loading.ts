/**
 * ui/loading.ts — start screen (PRD §8.1).
 *
 * Over a picture of the real game (already in game.html, so it shows before
 * this script runs): the title in bricks, a plate with the name, two
 * choices and the contact links. While assets load, a progress bar stands where
 * "Start" will be; everything else works from the first moment.
 *
 * The pixel tank is the menu cursor (ui/menuCursor.ts). Enter and Space press what
 * it points at; no other key starts the game, so shortcuts such as Cmd+R stay
 * safe. Esc is the second choice: it leads back to the résumé page.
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
} from '../data/profile';
import { createMenuCursor } from './menuCursor';
import { brickWord, sprite } from './pixels';

const TITLE = 'PLAYER 2';
const START_LABEL = 'Start';
const FACTS_LABEL = 'Just the facts';
const FACTS_HREF = './';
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
    <p class="start-name"></p>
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

  (wrap.querySelector('.start-name') as HTMLElement).textContent = NAME;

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
  factsLink.textContent = FACTS_LABEL;
  factsLink.href = FACTS_HREF;

  const cursor = createMenuCursor([startBtn, factsLink]);

  root.appendChild(wrap);

  const onEsc = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) factsLink.click();
  };
  window.addEventListener('keydown', onEsc);

  function setProgress(p: number, label?: string): void {
    const percent = Math.round(Math.max(0, Math.min(1, p)) * 100);
    fill.style.width = `${percent}%`;
    progress.setAttribute('aria-valuenow', String(percent));
    progressText.textContent = label ?? `Deploying tank... ${percent}%`;
  }
  setProgress(0);

  function waitForEnter(): Promise<void> {
    wrap.classList.add('ready');
    cursor.el.classList.add('arriving');

    return new Promise<void>((resolve) => {
      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', cursor.onKey);
        resolve();
      };
      startBtn.addEventListener('click', finish);
      window.addEventListener('keydown', cursor.onKey);
    });
  }

  // Battle City stage wipe. hide() closes NES-gray curtains over the start
  // screen and shows the STAGE card, resolving once the card is painted so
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
  // Only a slow device gets to see this. Building the world blocks the page, so
  // it moves by CSS alone, on transform and opacity.
  const stageWait = document.createElement('div');
  stageWait.className = 'stage-wait';
  const stageTank = document.createElement('div');
  stageTank.append(sprite('tank', 3));
  stageWait.append(stageTank, 'Loading');
  stageCard.append(stageWait);
  let coveredAt = 0; // performance.now() when the curtains finished closing

  function hide(): Promise<void> {
    window.removeEventListener('keydown', onEsc);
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
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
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
