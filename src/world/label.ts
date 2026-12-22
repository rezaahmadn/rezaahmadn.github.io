/**
 * label.ts — the floating name over a site (PRD §7.1).
 *
 * A canvas sprite with two lines: the project's title and, smaller, what the
 * building is. The pill hugs its text. It is painted at the resolution it is
 * shown at, and repainted only when it becomes the active site or gets its
 * "visited" check.
 */

import * as THREE from 'three';

/** Label layout is in CSS-like pixels; this many make one world unit at size 1. */
const PX_PER_UNIT = 42;
const TITLE_PX = 18;
const PLACE_PX = 12.5;
const TITLE_FONT = `650 ${TITLE_PX}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const PLACE_FONT = `500 ${PLACE_PX}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const PAD_X = 13;
const PAD_Y = 8;
const LINE_GAP = 5;
const CHECK_SIZE = 16;
const CHECK_GAP = 8;
/** Room around the pill for its outline. */
const BLEED = 2;
const RADIUS = 11;

const COLOR = {
  back: 'rgba(16, 21, 31, 0.78)',
  backActive: 'rgba(16, 21, 31, 0.94)',
  edge: 'rgba(231, 236, 243, 0.16)',
  edgeActive: '#e8a23d',
  title: '#f4f6ff',
  place: '#e9c48a',
  check: '#6fd3c6',
};

export interface Label {
  sprite: THREE.Sprite;
  /** World size at scale 1. */
  readonly width: number;
  readonly height: number;
  setActive(active: boolean): void;
  setVisited(): void;
}

/** The pill's size in label pixels for the measured widths of its two lines. */
export function pillSize(titleWidth: number, placeWidth: number, visited: boolean): { w: number; h: number } {
  const titleLine = titleWidth + (visited ? CHECK_GAP + CHECK_SIZE : 0);
  const lines = placeWidth > 0 ? TITLE_PX + LINE_GAP + PLACE_PX : TITLE_PX;
  return { w: Math.ceil(Math.max(titleLine, placeWidth) + 2 * PAD_X), h: Math.ceil(lines + 2 * PAD_Y) };
}

/** The outline of the pill. Safari has no roundRect before 16. */
function tracePill(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.beginPath();
  g.moveTo(RADIUS, 0);
  g.arcTo(w, 0, w, h, RADIUS);
  g.arcTo(w, h, 0, h, RADIUS);
  g.arcTo(0, h, 0, 0, RADIUS);
  g.arcTo(0, 0, w, 0, RADIUS);
  g.closePath();
}

/** `density` is device pixels per world unit where labels are shown; `size` scales the pill. */
export function createLabel(title: string, place: string | undefined, density: number, size = 1): Label {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  // Labels belong to the interface: nothing in the world hides them.
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 10;

  const scale = (density / PX_PER_UNIT) * size;
  let active = false;
  let visited = false;
  let width = 0;
  let height = 0;

  function paint(): void {
    if (!g) return;
    g.font = TITLE_FONT;
    const titleWidth = g.measureText(title).width;
    g.font = PLACE_FONT;
    const placeWidth = place ? g.measureText(place).width : 0;
    const { w, h } = pillSize(titleWidth, placeWidth, visited);

    const cw = Math.ceil((w + 2 * BLEED) * scale);
    const ch = Math.ceil((h + 2 * BLEED) * scale);
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
      texture.dispose(); // its GPU storage has the old size
    }
    g.setTransform(scale, 0, 0, scale, BLEED * scale, BLEED * scale);
    g.clearRect(-BLEED, -BLEED, w + 2 * BLEED, h + 2 * BLEED);

    tracePill(g, w, h);
    g.fillStyle = active ? COLOR.backActive : COLOR.back;
    g.fill();
    g.lineWidth = active ? 2 : 1;
    g.strokeStyle = active ? COLOR.edgeActive : COLOR.edge;
    g.stroke();

    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const titleLine = titleWidth + (visited ? CHECK_GAP + CHECK_SIZE : 0);
    const titleX = (w - titleLine) / 2;
    const titleBase = PAD_Y + TITLE_PX * 0.82;
    g.font = TITLE_FONT;
    g.fillStyle = COLOR.title;
    g.fillText(title, titleX, titleBase);
    if (place) {
      g.font = PLACE_FONT;
      g.fillStyle = COLOR.place;
      g.fillText(place, (w - placeWidth) / 2, PAD_Y + TITLE_PX + LINE_GAP + PLACE_PX * 0.82);
    }
    if (visited) {
      const x = titleX + titleWidth + CHECK_GAP;
      const y = titleBase - TITLE_PX * 0.36;
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = COLOR.check;
      g.beginPath();
      g.moveTo(x + 1, y);
      g.lineTo(x + 6, y + 5);
      g.lineTo(x + 15, y - 6);
      g.stroke();
    }

    width = cw / density;
    height = ch / density;
    texture.needsUpdate = true;
  }
  paint();

  return {
    sprite,
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    setActive(next) {
      if (next === active) return;
      active = next;
      paint();
    },
    setVisited() {
      if (visited) return;
      visited = true;
      paint();
    },
  };
}

// --- Placement -----------------------------------------------------------------

/** A rectangle in the camera's plane at the label's depth, by centre and half size. */
export interface ViewRect {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

/** The part of that plane a label may be in. */
export interface ViewLimits {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Free space kept between a label and what it avoids. */
const CLEARANCE = 0.2;

const clamp = (v: number, lo: number, hi: number): number =>
  lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v));

/** Would `label`, centred on (x, y), touch any of these? */
function hits(label: ViewRect, x: number, y: number, list: readonly ViewRect[], count: number): boolean {
  for (let i = 0; i < count; i++) {
    const o = list[i];
    if (
      Math.abs(x - o.x) < label.halfW + o.halfW + CLEARANCE - 1e-6 &&
      Math.abs(y - o.y) < label.halfH + o.halfH + CLEARANCE - 1e-6
    ) {
      return true;
    }
  }
  return false;
}

/** Things a label must not cover. Only the first `count` of `rects` are in use. */
export interface Obstacles {
  rects: ViewRect[];
  count: number;
}

/**
 * Moves `label` as little as possible so that it is inside `limits` and covers
 * neither the HUD nor anything in `keepClear`; if there is no such place, it still
 * stays off the HUD. Writes to `label`.
 */
export function placeInView(label: ViewRect, limits: ViewLimits, hud: Obstacles, keepClear: Obstacles): void {
  const minX = limits.minX + label.halfW;
  const maxX = limits.maxX - label.halfW;
  const minY = limits.minY + label.halfH;
  const maxY = limits.maxY - label.halfH;
  const { x: fromX, y: fromY } = label;
  const x0 = clamp(fromX, minX, maxX);
  const y0 = clamp(fromY, minY, maxY);

  let bestX = x0;
  let bestY = y0;
  let best = Infinity;
  const consider = (x: number, y: number, strict: boolean): void => {
    if (x < minX - 1e-6 && x !== x0) return;
    if (x > maxX + 1e-6 && x !== x0) return;
    if (y < minY - 1e-6 || y > maxY + 1e-6) return;
    const cost = Math.hypot(x - fromX, y - fromY);
    if (cost >= best) return;
    if (hits(label, x, y, hud.rects, hud.count)) return;
    if (strict && hits(label, x, y, keepClear.rects, keepClear.count)) return;
    best = cost;
    bestX = x;
    bestY = y;
  };

  // The nearest free place touches the limits or the edges of what is in the way.
  const total = hud.count + keepClear.count;
  const rect = (i: number): ViewRect => (i < hud.count ? hud.rects[i] : keepClear.rects[i - hud.count]);
  const xAt = (k: number): number => {
    if (k === 0) return x0;
    const o = rect((k - 1) >> 1);
    const reach = o.halfW + label.halfW + CLEARANCE;
    return k % 2 ? o.x - reach : o.x + reach;
  };
  const yAt = (k: number): number => {
    if (k === 0) return y0;
    const o = rect((k - 1) >> 1);
    const reach = o.halfH + label.halfH + CLEARANCE;
    return k % 2 ? o.y - reach : o.y + reach;
  };
  for (const strict of [true, false]) {
    for (let i = 0; i <= 2 * total; i++) {
      for (let j = 0; j <= 2 * total; j++) consider(xAt(i), yAt(j), strict);
    }
    if (best < Infinity) break;
  }
  label.x = bestX;
  label.y = bestY;
}
