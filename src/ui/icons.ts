/**
 * ui/icons.ts — the interface's line icons: one 24-unit grid, one round stroke.
 * Pictures (tank, houses, the commander) are pixels, see ./pixels.
 */

const PATHS = {
  left: 'M20 12H6M12 5l-7 7 7 7',
  right: 'M4 12h14M12 5l7 7-7 7',
  sound: 'M2.5 9.5v5h3l4 4v-13l-4 4zM7 11v2M14 9a4.2 4.2 0 0 1 0 6M17.8 5.5a9 9 0 0 1 0 13',
  mute: 'M2.5 9.5v5h3l4 4v-13l-4 4zM7 11v2M14.5 8.5l7 7M21.5 8.5l-7 7',
  page: 'M6 3h8l4 4v14H6zM9.5 11h5M9.5 15h5',
  mail: 'M3 6h18v12H3zM3.5 7l8.5 6.5L20.5 7',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  rotate: 'M19.5 13a7.5 7.5 0 1 1-2.2-6.3L20 9.5M20 4.5v5h-5',
  pause: 'M8.5 5v14M15.5 5v14',
  play: 'M8 5l11 7-11 7z',
  keys: 'M3 6h18v12H3zM7 10h.01M12 10h.01M17 10h.01M8 14h8',
  check: 'M4.5 12.5l5 5L19.5 7',
} as const;

export type IconName = keyof typeof PATHS;

/** Decorative: the text beside it, or the control's label, carries the meaning. */
export function icon(name: IconName, size = 22, stroke = 2.8): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const attributes = {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': stroke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  };
  for (const [k, v] of Object.entries(attributes)) svg.setAttribute(k, String(v));
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.appendChild(path);
  return svg;
}
