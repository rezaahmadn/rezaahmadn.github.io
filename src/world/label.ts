/**
 * label.ts — the floating name over a site (PRD §7.1).
 *
 * A canvas sprite: a green road sign with the project's title and, smaller, what
 * the building is. The plate hugs its text. It is painted at the resolution it is
 * shown at, and repainted only when it gets its "visited" check or the web font
 * arrives. world/poi.ts makes the active site's label the big one.
 */

import * as THREE from 'three';

/** Label layout is in CSS-like pixels; this many make one world unit at size 1. */
const PX_PER_UNIT = 42;
const TITLE_PX = 17;
const PLACE_PX = 13.5;
/** World units the title is high at size 1. */
export const TITLE_HEIGHT = TITLE_PX / PX_PER_UNIT;
const FAMILY = '"M PLUS Rounded 1c", ui-rounded, system-ui, sans-serif';
const TITLE_FONT = `900 ${TITLE_PX}px ${FAMILY}`;
const PLACE_FONT = `700 ${PLACE_PX}px ${FAMILY}`;
const OUTLINE = 2.5;
const RIM = 2.5;
const LIP = 5;
const RADIUS = 13;
/** From the plate's outer edge to its text; the lip comes on top of it below. */
const PAD_X = 13;
const PAD_Y = 9;
const LINE_GAP = 1;
const CHECK_SIZE = 17;
const CHECK_GAP = 7;

/** The plate of styles/plate.css, in its green. */
const COLOR = {
  outline: '#1c2541',
  rim: '#ffffff',
  face: '#0b8040',
  lip: '#075a2c',
  text: '#ffffff',
  check: '#ffcb1f',
  checkLip: '#d99400',
};

export interface Label {
  sprite: THREE.Sprite;
  /** World size at scale 1. */
  readonly width: number;
  readonly height: number;
  setVisited(): void;
}

/** The plate's size in label pixels for the measured widths of its two lines. */
export function plateSize(titleWidth: number, placeWidth: number, visited: boolean): { w: number; h: number } {
  const titleLine = titleWidth + (visited ? CHECK_GAP + CHECK_SIZE : 0);
  const lines = placeWidth > 0 ? TITLE_PX + LINE_GAP + PLACE_PX : TITLE_PX;
  return { w: Math.ceil(Math.max(titleLine, placeWidth) + 2 * PAD_X), h: Math.ceil(lines + 2 * PAD_Y + LIP) };
}

/** Fills a rectangle with round corners. Safari has no roundRect before 16. */
function fillRound(
  g: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function paintPlate(g: CanvasRenderingContext2D, w: number, h: number): void {
  const inset = OUTLINE + RIM;
  fillRound(g, COLOR.outline, 0, 0, w, h, RADIUS);
  fillRound(g, COLOR.rim, OUTLINE, OUTLINE, w - 2 * OUTLINE, h - 2 * OUTLINE, RADIUS - OUTLINE);
  fillRound(g, COLOR.lip, inset, inset, w - 2 * inset, h - 2 * inset, RADIUS - inset);
  fillRound(g, COLOR.face, inset, inset, w - 2 * inset, h - 2 * inset - LIP, RADIUS - inset);
}

/** The yellow block that says this site was visited. */
function paintCheck(g: CanvasRenderingContext2D, x: number, y: number): void {
  const s = CHECK_SIZE;
  fillRound(g, COLOR.outline, x, y, s, s, 5);
  fillRound(g, COLOR.checkLip, x + 2, y + 2, s - 4, s - 4, 3);
  fillRound(g, COLOR.check, x + 2, y + 2, s - 4, s - 6, 3);
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = COLOR.outline;
  g.beginPath();
  g.moveTo(x + 5.2, y + 8.6);
  g.lineTo(x + 8, y + 11.2);
  g.lineTo(x + 12.8, y + 5.6);
  g.stroke();
}

/** Calls `repaint` when the web font arrives, unless it is there already. The game runs without it. */
function whenFontArrives(repaint: () => void): void {
  const fonts = document.fonts as FontFaceSet | undefined;
  if (!fonts || (fonts.check(TITLE_FONT) && fonts.check(PLACE_FONT))) return;
  Promise.all([fonts.load(TITLE_FONT), fonts.load(PLACE_FONT)]).then(repaint, () => {});
}

/** `density` is device pixels per world unit where labels are shown; `size` scales the plate. */
export function createLabel(title: string, place: string | undefined, density: number, size = 1): Label {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  // Labels belong to the interface: nothing in the world hides or shades them.
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, fog: false });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 10;

  const scale = (density / PX_PER_UNIT) * size;
  let visited = false;
  let width = 0;
  let height = 0;

  function paint(): void {
    if (!g) return;
    g.font = TITLE_FONT;
    const titleWidth = g.measureText(title).width;
    g.font = PLACE_FONT;
    const placeWidth = place ? g.measureText(place).width : 0;
    const { w, h } = plateSize(titleWidth, placeWidth, visited);

    const cw = Math.ceil(w * scale);
    const ch = Math.ceil(h * scale);
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
      texture.dispose(); // its GPU storage has the old size
    }
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, w, h);
    paintPlate(g, w, h);

    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = COLOR.text;
    const titleX = (w - titleWidth - (visited ? CHECK_GAP + CHECK_SIZE : 0)) / 2;
    g.font = TITLE_FONT;
    g.fillText(title, titleX, PAD_Y + TITLE_PX * 0.86);
    if (place) {
      g.font = PLACE_FONT;
      g.fillText(place, (w - placeWidth) / 2, PAD_Y + TITLE_PX + LINE_GAP + PLACE_PX * 0.86);
    }
    if (visited) paintCheck(g, titleX + titleWidth + CHECK_GAP, PAD_Y + (TITLE_PX - CHECK_SIZE) / 2);

    width = cw / density;
    height = ch / density;
    texture.needsUpdate = true;
  }
  paint();
  whenFontArrives(paint);

  return {
    sprite,
    get width() {
      return width;
    },
    get height() {
      return height;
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
