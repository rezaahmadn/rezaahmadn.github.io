/**
 * ui/dialog.ts — intro speech bubble (PRD §8.3).
 *
 * A cream plate with the pixel commander and a tail, anchored to the tank by
 * projecting its world position to screen space every frame: above it, or on
 * phones, where the HUD fills the top, below it. Three steps of copy (shorter
 * on touch); advance on SPACE / click / tap; one lamp per step. After
 * step 3, or at once with the close button, the bubble dismisses permanently
 * (per-visit; done=true).
 */

import { widening } from '../camera';
import type { IntroDialog } from '../types';
import { FIRST_NAME } from '../data/profile';
import { closeButton } from './closeButton';
import { sprite } from './pixels';
import { showTyped } from './typewriter';

const WHO = `Commander ${FIRST_NAME}`;
const TYPE_CPS = 45; // typewriter chars/second
const TAIL = 12; // px
/** Anchor over the turret to the tank's lower edge, as a share of a wide screen's height. */
const TANK_HEIGHT = 0.19;
/** The phones of comms.css. */
const phone = window.matchMedia(
  '(max-width: 700px) and (orientation: portrait), (max-height: 500px) and (orientation: landscape)',
);

interface Step {
  text: string;
  touch?: string;
}

const STEPS: Step[] = [
  {
    text: `*bzzt* Commander ${FIRST_NAME} here — glad you pressed start, soldier. By day I ship web and mobile apps. Out here, I drive the tank. Over.`,
    touch: `*bzzt* Commander ${FIRST_NAME} here. By day I ship web and mobile apps. Out here, I drive the tank. Over.`,
  },
  {
    text: 'Controls, listen up: WASD drives. ◄ ► swings the turret. SPACE fires. Go on — squeeze one off. Over.',
    touch: 'Left stick drives. Drag the right side to swing the turret. Then tap FIRE. Over.',
  },
  {
    text: "No missions. No score. No ending. Every building with a floating sign is one of my projects, or a landmark about how I work, and the things standing on it tell you what it does. Put a shell near one and I'll send you the field report. Out.",
    touch: "Every building with a floating sign is one of my projects, or a landmark about how I work. Put a shell near one and I'll send you the field report. Out.",
  },
];

function mustGet(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[dialog] missing #${id} root element`);
  return el;
}

export function createIntroDialog(isTouch: boolean): IntroDialog {
  const root = mustGet('dialog');

  const bubble = document.createElement('div');
  bubble.className = 'bubble plate hidden';
  // #dialog is an absolute 0-size container at viewport (0,0); positioning the
  // bubble absolutely lets left/top read as viewport coordinates.
  bubble.style.position = 'absolute';
  bubble.innerHTML = `
    <div class="who"><b class="commander-name"></b> <span>Transmission</span></div>
    <div class="text"></div>
    <div class="dots"></div>
  `;
  bubble.prepend(sprite('commander', 5));
  (bubble.querySelector('.commander-name') as HTMLElement).textContent = WHO;
  const textEl = bubble.querySelector('.text') as HTMLElement;
  const dotsEl = bubble.querySelector('.dots') as HTMLElement;

  // Build step dots + advance hint.
  for (let i = 0; i < STEPS.length; i++) {
    dotsEl.appendChild(document.createElement('i'));
  }
  const hint = document.createElement('span');
  hint.className = 'hint';
  hint.textContent = isTouch ? 'tap to continue' : 'space / click';
  dotsEl.appendChild(hint);
  const dotEls = Array.from(dotsEl.querySelectorAll('i'));

  bubble.appendChild(closeButton('Skip the intro', finish));

  root.appendChild(bubble);

  const api: IntroDialog = {
    done: false,
    start,
    update,
  };

  let started = false;
  let step = 0;
  let anchorFn: (() => { x: number; y: number } | null) | null = null;

  // Typewriter reveal: first advance-press skips to the full line, the next
  // one moves to the following step (radio-transmission feel, PRD §8.3).
  let fullText = '';
  let age = 0; // seconds since the line began
  let typed = 0; // characters shown

  function render(): void {
    const s = STEPS[step];
    fullText = isTouch && s.touch ? s.touch : s.text;
    dotEls.forEach((d, i) => d.classList.toggle('on', i === step));

    age = 0;
    type(0);
  }

  function type(count: number): void {
    typed = Math.min(fullText.length, count);
    showTyped(textEl, fullText, typed);
  }

  function advance(): void {
    if (api.done || !started) return;
    if (typed < fullText.length) {
      // Mid-type: complete the current line instead of advancing.
      type(fullText.length);
      return;
    }
    step++;
    if (step >= STEPS.length) {
      finish();
      return;
    }
    render();
  }

  function finish(): void {
    api.done = true;
    bubble.classList.add('hidden');
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('pointerdown', onPointer);
    window.setTimeout(() => {
      bubble.style.display = 'none';
    }, 220);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.code === 'Space') {
      e.preventDefault();
      advance();
    }
  }

  function onPointer(e: PointerEvent): void {
    // A press on a card, the menu or a button of the HUD is meant for that.
    if ((e.target as Element).closest('dialog, button, a')) return;
    advance();
  }

  function start(anchor: () => { x: number; y: number } | null): void {
    if (started) return;
    started = true;
    anchorFn = anchor;
    step = 0;
    render();
    bubble.classList.remove('hidden');
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
  }

  function update(dt: number): void {
    if (api.done || !started || !anchorFn) return;
    age += dt;
    const due = Math.floor(age * TYPE_CPS);
    if (due > typed && typed < fullText.length) type(due);
    const p = anchorFn();
    if (!p) {
      // Tank not on screen (behind camera): hide the bubble this frame.
      bubble.classList.add('hidden');
      return;
    }
    bubble.classList.remove('hidden');
    // Without enough room it comes over the tank; its margins stay free.
    const height = bubble.offsetHeight;
    const { marginTop, marginBottom } = getComputedStyle(bubble);
    const top = phone.matches
      ? Math.min(p.y + (TANK_HEIGHT / widening(window.innerWidth / window.innerHeight)) * window.innerHeight + TAIL, window.innerHeight - parseFloat(marginBottom) - height)
      : Math.max(p.y - TAIL - height, parseFloat(marginTop));
    bubble.style.left = `${p.x}px`;
    bubble.style.top = `${top - parseFloat(marginTop)}px`;
  }

  return api;
}
