/**
 * devflags.ts — URL flags for development and screenshots. None of them do
 * anything unless their parameter is in the URL, so normal play is unaffected.
 *
 *   ?spawn=x,z          drop the tank at a world position
 *   ?showcase=1         pull the camera back (SHOWCASE_ZOOM) for a wide view,
 *                       skip the intro bubble and radio, and expose the site
 *                       positions on window.__sites
 *   ?showcase=<site-id> same, but at normal zoom with the tank parked in front
 *                       of that site (e.g. ?showcase=ai-workshop)
 */

/** Camera distance multiplier for the wide showcase view. */
export const SHOWCASE_ZOOM = 1.9;

export interface ShowcaseFlag {
  zoom: number;
  /** Site id to park beside, if any. */
  focus?: string;
}

export function readShowcase(search: string): ShowcaseFlag | null {
  const raw = new URLSearchParams(search).get('showcase');
  if (raw === null || raw.trim() === '' || raw === '0') return null;
  if (raw === '1') return { zoom: SHOWCASE_ZOOM };
  return { zoom: 1, focus: raw.trim() };
}

export function readSpawn(search: string): { x: number; z: number } | null {
  const raw = new URLSearchParams(search).get('spawn');
  if (!raw) return null;
  const [x, z] = raw.split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
}
