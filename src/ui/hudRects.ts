/**
 * ui/hudRects.ts — where the HUD's panels are on the screen, for things in the
 * world that must stay clear of them. Measured now and then, not every frame:
 * reading layout is slow and the panels rarely move.
 */

const PANELS = '.hud-panel, .minimap, .mute-btn';
const REFRESH_MS = 500;

export function createHudRects(): () => readonly DOMRect[] {
  let rects: DOMRect[] = [];
  let measuredAt = -Infinity;
  return () => {
    const now = performance.now();
    if (now - measuredAt > REFRESH_MS) {
      measuredAt = now;
      rects = Array.from(document.querySelectorAll(PANELS), (el) => el.getBoundingClientRect());
    }
    return rects;
  };
}
