/**
 * ui/hud.ts — controls legend and status (PRD §8.2).
 *
 * Two small dark panels. Top left: the controls (keyboard or touch copy) and the
 * way to the classic page; its colours calm down after the first shot. Bottom
 * left: sites visited and a "stage #<seed>" chip that copies a ?seed= share URL
 * on click and flashes "copied!".
 */

import type { HUD } from '../types';

const COPIED_MS = 1200;

function mustGet(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[hud] missing #${id} root element`);
  return el;
}

function shareUrl(seed: number): string {
  const url = new URL(window.location.href);
  url.searchParams.set('seed', String(seed));
  return url.toString();
}

async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    /* fall through to legacy path */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  ta.style.pointerEvents = 'none';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    /* best effort */
  }
  document.body.removeChild(ta);
}

export function createHUD(seed: number, isTouch: boolean): HUD {
  const root = mustGet('hud');

  const hud = document.createElement('div');
  hud.className = 'hud-panel hud';

  const keys = document.createElement('div');
  keys.className = 'keys';

  const legend: Array<[string, string]> = isTouch
    ? [
        ['left stick', 'drive'],
        ['drag right side', 'turret'],
        ['🔘', 'fire'],
      ]
    : [
        ['W A S D', 'drive'],
        ['← →', 'turret'],
        ['SPACE', 'fire'],
      ];

  for (const [key, label] of legend) {
    const span = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = key;
    span.appendChild(b);
    span.appendChild(document.createTextNode(` ${label}`));
    keys.appendChild(span);
  }
  hud.appendChild(keys);

  // "classic site" escape hatch under the control legend — nobody is ever
  // trapped in the game (PRD §2 two-door entry).
  const classicLink = document.createElement('a');
  classicLink.className = 'classic-link';
  classicLink.textContent = '📄 classic site';
  classicLink.href = 'classic.html';
  hud.appendChild(classicLink);
  root.appendChild(hud);

  // Bottom left: sites visited, and the seed, which copies a link to this world.
  const status = document.createElement('div');
  status.className = 'hud-panel status';
  const sites = document.createElement('div');
  sites.className = 'sites';
  const seedChip = document.createElement('div');
  seedChip.className = 'seed';
  const baseLabel = `stage #${seed}`;
  seedChip.textContent = baseLabel;
  seedChip.title = 'Copy a shareable link to this world';
  status.append(sites, seedChip);
  root.appendChild(status);

  let flashTimer = 0;
  seedChip.addEventListener('click', () => {
    void copyText(shareUrl(seed));
    seedChip.textContent = 'copied!';
    seedChip.classList.add('copied');
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => {
      seedChip.textContent = baseLabel;
      seedChip.classList.remove('copied');
    }, COPIED_MS);
  });

  function fadeAfterFirstShot(): void {
    hud.classList.add('dim');
  }

  function setSites(visited: number, total: number): void {
    sites.textContent = `sites ${visited}/${total}`;
  }

  return { fadeAfterFirstShot, setSites, element: hud };
}
