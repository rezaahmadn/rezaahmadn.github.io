/**
 * ui/hud.ts — the controls plate and the sites panel (PRD §8.2).
 *
 * Controls: a blue plate with the keys and the way to the résumé page. After
 * the first shot it folds to that link and a button that shows the keys again
 * (on touch, to the link alone).
 * Sites: a cream plate with "Stage <seed>", which copies a link to this world,
 * and one pixel house per site, lit when the site has been visited.
 */

import type { HUD } from '../types';
import { icon, type IconName } from './icons';
import { sprite } from './pixels';

const COPIED_MS = 1200;
/** One pixel of a house, CSS px; hud.css shrinks the houses on small screens. */
const HOUSE_PIXEL = 3;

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

/** A key cap, or for touch the gesture in words. */
type Control = string | { icon: IconName; label: string };

const KEYBOARD: ReadonlyArray<readonly [Control[], string]> = [
  [['W', 'A', 'S', 'D'], 'Drive'],
  [[{ icon: 'left', label: 'Left arrow' }, { icon: 'right', label: 'Right arrow' }], 'Turret'],
  [['Space'], 'Fire'],
  [['Esc'], 'Menu'],
];
const TOUCH: ReadonlyArray<readonly [string, string]> = [
  ['Left stick', 'Drive'],
  ['Drag right side', 'Turret'],
  ['Red button', 'Fire'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** A button that does not take the focus when clicked: the next SPACE belongs to the gun. */
function hudButton(className: string, text: string): HTMLButtonElement {
  const button = el('button', className, text);
  button.type = 'button';
  button.addEventListener('mousedown', (e) => e.preventDefault());
  return button;
}

function keyCap(control: Control): HTMLElement {
  if (typeof control === 'string') return el('span', control.length > 1 ? 'key wide' : 'key', control);
  const cap = el('span', 'key');
  cap.setAttribute('role', 'img');
  cap.setAttribute('aria-label', control.label);
  cap.appendChild(icon(control.icon, 15, 3.6));
  return cap;
}

/** The controls as rows of key (or gesture) and action. */
export function controlKeys(isTouch: boolean): HTMLElement {
  const keys = el('div', 'keys');
  if (isTouch) {
    for (const [gesture, action] of TOUCH) keys.append(el('span', '', gesture), el('b', '', action));
  } else {
    for (const [controls, action] of KEYBOARD) {
      const caps = el('span', 'caps');
      caps.append(...controls.map(keyCap));
      keys.append(caps, el('b', '', action));
    }
  }
  return keys;
}

function createControls(isTouch: boolean): { element: HTMLElement; fold(): void } {
  const element = el('div', 'plate blue hud-panel hud');
  const keys = controlKeys(isTouch);
  keys.id = 'hud-keys';

  const more = el('div', 'hud-more');
  const toggle = hudButton('hud-toggle', '');
  toggle.setAttribute('aria-controls', keys.id);
  toggle.hidden = true;
  const resumeLink = el('a', 'resume-link');
  resumeLink.href = './';
  resumeLink.append(icon('page', 20, 2.6), 'Résumé page');
  more.append(toggle, resumeLink);
  element.append(keys, more);

  function show(open: boolean): void {
    keys.hidden = !open;
    toggle.textContent = open ? 'Hide controls' : 'Controls';
    toggle.setAttribute('aria-expanded', String(open));
    element.classList.toggle('folded', !open);
    element.classList.remove('pop');
    void element.offsetWidth; // restarts the bounce
    element.classList.add('pop');
  }
  toggle.addEventListener('click', () => show(keys.hidden));

  return {
    element,
    fold() {
      toggle.hidden = isTouch;
      show(false);
    },
  };
}

function createSitesPanel(seed: number): { element: HTMLElement; setSites: HUD['setSites'] } {
  const element = el('div', 'plate hud-panel sites');
  const head = el('div', 'sites-head');
  const stage = `Stage ${seed}`;
  const seedButton = hudButton('seed', stage);
  seedButton.title = 'Copy a shareable link to this world';
  const count = el('span', 'count');
  count.setAttribute('aria-hidden', 'true');
  head.append(seedButton, count);
  const houses = el('div', 'houses');
  houses.setAttribute('role', 'img');
  element.append(head, houses);

  let flashTimer = 0;
  seedButton.addEventListener('click', () => {
    void copyText(shareUrl(seed));
    seedButton.textContent = 'copied!';
    seedButton.classList.add('copied');
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => {
      seedButton.textContent = stage;
      seedButton.classList.remove('copied');
    }, COPIED_MS);
  });

  let lit = 0;
  function setSites(visited: number, total: number): void {
    count.textContent = `${visited}/${total}`;
    houses.setAttribute('aria-label', `${visited} of ${total} sites visited`);
    while (houses.children.length < total) houses.appendChild(sprite('houseOff', HOUSE_PIXEL));
    for (; lit < visited; lit++) {
      const house = sprite('house', HOUSE_PIXEL);
      house.classList.add('hop');
      houses.children[lit].replaceWith(house);
    }
  }
  return { element, setSites };
}

export function createHUD(seed: number, isTouch: boolean): HUD {
  const root = mustGet('hud');
  const controls = createControls(isTouch);
  const sites = createSitesPanel(seed);
  root.append(controls.element, sites.element);
  return { fadeAfterFirstShot: controls.fold, setSites: sites.setSites, element: controls.element };
}
