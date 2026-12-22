/**
 * ui/menuCursor.ts — the pixel tank that points at an entry of a menu, as in the
 * 8-bit game (start screen, pause menu). It goes to the focused or hovered entry
 * and lives inside it, so CSS can place it. The up and down arrows move it.
 */

import { sprite } from './pixels';

export interface MenuCursor {
  readonly el: SVGSVGElement;
  /** Point at an entry and focus it. */
  focus(entry: HTMLElement): void;
  /** Up and down move; Enter and Space press the entry pointed at when no control has the focus. */
  onKey(e: KeyboardEvent): void;
}

export function createMenuCursor(entries: readonly HTMLElement[]): MenuCursor {
  const el = sprite('tank', 5);
  el.classList.add('cursor');
  let chosen = entries[0];
  chosen.prepend(el);

  function choose(entry: HTMLElement): void {
    if (entry.contains(el)) return;
    chosen = entry;
    el.classList.remove('arriving');
    entry.prepend(el);
  }

  function focus(entry: HTMLElement): void {
    entry.focus();
    choose(entry);
  }

  for (const entry of entries) {
    entry.addEventListener('focus', () => choose(entry));
    // Not pointerenter: a menu that opens under a resting mouse fires that too.
    entry.addEventListener('pointermove', () => {
      if (entry.contains(el)) return;
      // Focus follows, so that Enter always goes where the tank points.
      if (entries.includes(document.activeElement as HTMLElement)) entry.focus();
      choose(entry);
    });
  }

  return {
    el,
    focus,
    onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = entries.indexOf(chosen) + (e.key === 'ArrowUp' ? -1 : 1);
        focus(entries[Math.max(0, Math.min(entries.length - 1, next))]);
      } else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !document.activeElement?.matches('a, button')) {
        e.preventDefault();
        chosen.click();
      }
    },
  };
}
