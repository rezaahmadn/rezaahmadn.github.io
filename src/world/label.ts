/**
 * label.ts — the floating name over a site (PRD §7.1).
 *
 * A canvas sprite with two lines: the project's title and, smaller, what the
 * building is. The pill hugs its text. It is painted at the resolution it is
 * shown at, and repainted only when it becomes the active site or gets its
 * "visited" check.
 */

import * as THREE from 'three';

/** Label layout is in CSS-like pixels; this many make one world unit. */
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

/** `density` is device pixels per world unit where labels are shown. */
export function createLabel(title: string, place: string | undefined, density: number): Label {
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

  const scale = density / PX_PER_UNIT;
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

    g.beginPath();
    g.roundRect(0, 0, w, h, RADIUS);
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

/** Where a label may be, same plane: the view minus the room the HUD needs. */
export interface ViewLimits {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const SIGN_GAP = 0.2;

/**
 * Moves `label` the least that brings it inside `limits`, then below any painted
 * sign it would cover. Writes to `label`.
 */
export function placeInView(label: ViewRect, limits: ViewLimits, signs: readonly ViewRect[], signCount = signs.length): void {
  const clamp = (v: number, lo: number, hi: number): number => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  label.x = clamp(label.x, limits.minX + label.halfW, limits.maxX - label.halfW);
  const clampedY = clamp(label.y, limits.minY + label.halfH, limits.maxY - label.halfH);
  if (clampedY === label.y) return;
  label.y = clampedY;

  // Each pass can only move the label down, past one sign at most.
  for (let pass = 0; pass < signCount; pass++) {
    for (let i = 0; i < signCount; i++) {
      const s = signs[i];
      const apart =
        Math.abs(label.x - s.x) >= label.halfW + s.halfW || Math.abs(label.y - s.y) >= label.halfH + s.halfH;
      if (!apart) label.y = s.y - s.halfH - label.halfH - SIGN_GAP;
    }
  }
  if (label.y - label.halfH < limits.minY) label.y = clampedY;
}
