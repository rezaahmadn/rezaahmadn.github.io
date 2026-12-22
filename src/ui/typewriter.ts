/**
 * ui/typewriter.ts — text that types itself. The part still to come is laid out
 * but not visible, so a box keeps its size and no word jumps to the next line.
 */

import { icon, type IconName } from './icons';

/** Arrow characters in the copy are drawn as icons, with a name for screen readers. */
const ARROWS: Readonly<Record<string, { icon: IconName; label: string }>> = {
  '◄': { icon: 'left', label: 'left arrow' },
  '►': { icon: 'right', label: 'right arrow' },
};

function nodes(text: string): Array<string | HTMLElement> {
  return text.split(/([◄►])/).map((part) => {
    const arrow = ARROWS[part];
    if (!arrow) return part;
    const el = document.createElement('span');
    el.className = 'arrow';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', arrow.label);
    el.appendChild(icon(arrow.icon, 18, 3.6));
    return el;
  });
}

/** Shows the first `typed` characters of `text` in `el`. */
export function showTyped(el: HTMLElement, text: string, typed: number): void {
  const rest = document.createElement('span');
  rest.className = 'untyped';
  rest.append(...nodes(text.slice(typed)));
  el.replaceChildren(...nodes(text.slice(0, typed)), rest);
}
