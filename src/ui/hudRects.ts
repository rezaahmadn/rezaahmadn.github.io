/**
 * ui/hudRects.ts — where the HUD's panels are on the screen, for things in the
 * world that must stay clear of them. Measured now and then, not every frame:
 * reading layout is slow and the panels rarely move or appear.
 */

/** The joystick only where it rests: under the thumb it is part of the driving. */
const PANELS = [
  '.hud-panel, .minimap, .hud-btn, .fire-btn, .joystick:not(.held)',
  '.radio:not(.hidden), .hold-fire:not(.hidden)', // on a phone they reach far up
].join();
const REFRESH_MS = 500;

export function createHudRects(): () => readonly DOMRect[] {
  let rects: DOMRect[] = [];
  let measuredAt = -Infinity;
  return () => {
    const now = performance.now();
    if (now - measuredAt > REFRESH_MS) {
      measuredAt = now;
      rects = Array.from(document.querySelectorAll(PANELS), (el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
    }
    return rects;
  };
}
