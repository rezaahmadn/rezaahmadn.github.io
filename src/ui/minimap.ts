/**
 * ui/minimap.ts — the round map in the top right corner (PRD §8.2).
 *
 * Heading up, like a car's sat-nav: the tank sits at the centre pointing up and
 * the world turns around it.
 *   - the ground is a picture of the whole world, painted once in flat colours
 *     from ctx.sampleGround with the roads on top, then drawn each frame under a
 *     translate(to tank) + rotate(to heading) transform;
 *   - every site is a red mark, yellow once visited: a dot for a project, a
 *     diamond for a landmark. A site beyond the map's edge shows as an arrow on
 *     the rim pointing the way there;
 *   - a small N on the rim shows where north is.
 *
 * Per frame only cheap work happens (one image and a few marks).
 */

import * as THREE from 'three';
import type { GameContext, MinimapSystem, PlacedPOI } from '../types';
import { WORLD_SIZE, WATER_LEVEL } from '../config';
import type { RoadLayout } from '../world/roads';

/** Ground samples along each side of the world, taken once. */
const GRID = 200;
const PPU = 5; // px per world unit in the picture of the world
/** World units from the tank to the rim (the map's zoom). */
const VIEW_RADIUS = 50;
/** The picture spans the whole terrain. */
const HALF_WORLD = WORLD_SIZE / 2;
/** Ground this close above the water is drawn as beach. */
const BEACH_RISE = 0.45;
/** Wider than life, so that roads read at this scale. */
const ROAD_WIDTH = 3.4;

const COLOR = {
  grass: '#5cc04b',
  sand: '#f2d684',
  water: '#3bb5f0',
  road: '#fffaf0',
  site: '#d92c23',
  visited: '#ffcb1f',
  ink: '#1c2541',
  white: '#ffffff',
};

export function createMinimap(
  ctx: GameContext,
  pois: PlacedPOI[],
  roads?: RoadLayout,
): MinimapSystem {
  const root = document.getElementById('hud');
  if (!root) throw new Error('[minimap] missing #hud root element');

  const el = document.createElement('div');
  el.className = 'minimap';
  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  root.appendChild(el);

  // hud.css sizes the map; marks keep their size on a small one.
  const size = canvas.clientWidth || 100;
  const R = size / 2;
  const scaleWorld = R / VIEW_RADIUS; // CSS px per world unit
  const mark = size > 140 ? 4.5 : 3.6;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('[minimap] 2D context unavailable');
  g.scale(dpr, dpr);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';

  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = worldCanvas.height = WORLD_SIZE * PPU;
  paintWorld(worldCanvas);

  /** Pixel (0,0) is the world's (-x, -z) corner. */
  function paintWorld(c: HTMLCanvasElement): void {
    const w = c.getContext('2d');
    if (!w) throw new Error('[minimap] world 2D context unavailable');
    w.fillStyle = COLOR.grass;
    w.fillRect(0, 0, c.width, c.height);

    const cell = WORLD_SIZE / GRID;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const h = ctx.sampleGround(-HALF_WORLD + (i + 0.5) * cell, -HALF_WORLD + (j + 0.5) * cell).height;
        if (h >= WATER_LEVEL + BEACH_RISE) continue;
        w.fillStyle = h < WATER_LEVEL ? COLOR.water : COLOR.sand;
        w.fillRect(i * cell * PPU, j * cell * PPU, cell * PPU + 0.5, cell * PPU + 0.5);
      }
    }

    w.lineCap = 'round';
    w.lineJoin = 'round';
    w.strokeStyle = COLOR.road;
    w.lineWidth = ROAD_WIDTH * PPU;
    for (const { points } of roads?.paths ?? []) {
      w.beginPath();
      for (const p of points) w.lineTo((p.x + HALF_WORLD) * PPU, (p.z + HALF_WORLD) * PPU);
      w.stroke();
    }
  }

  // --- Dynamic layer -------------------------------------------------------
  const visited = new Set<string>();

  function setVisited(id: string): void {
    visited.add(id);
  }

  /** Fills the current path in `fill` with a navy outline around it. */
  function inkAndFill(fill: string): void {
    g!.lineJoin = 'round';
    g!.lineWidth = 2;
    g!.strokeStyle = COLOR.ink;
    g!.stroke();
    g!.fillStyle = fill;
    g!.fill();
  }

  function dot(x: number, y: number): void {
    g!.beginPath();
    g!.arc(x, y, mark, 0, Math.PI * 2);
  }

  function diamond(x: number, y: number): void {
    const d = mark * 1.35;
    g!.beginPath();
    g!.moveTo(x, y - d);
    g!.lineTo(x + d, y);
    g!.lineTo(x, y + d);
    g!.lineTo(x - d, y);
    g!.closePath();
  }

  /** An arrow on the rim, pointing outwards along `angle`. */
  function rimArrow(angle: number): void {
    const at = R - mark * 1.4;
    g!.save();
    g!.translate(R + Math.cos(angle) * at, R + Math.sin(angle) * at);
    g!.rotate(angle);
    g!.beginPath();
    g!.moveTo(mark, 0);
    g!.lineTo(-mark * 0.6, -mark * 0.8);
    g!.lineTo(-mark * 0.6, mark * 0.8);
    g!.closePath();
    g!.restore();
  }

  function update(tankPos: THREE.Vector3, forward: THREE.Vector3): void {
    // Rotate the map so the tank's forward points to the top of the disc.
    // θ = −π/2 − atan2(fz, fx): forward (0,0,−1) → 0 (already north-up).
    const theta = -Math.PI / 2 - Math.atan2(forward.z, forward.x);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // The corners are cut off by hud.css. Ground beyond the world is grass.
    g!.fillStyle = COLOR.grass;
    g!.fillRect(0, 0, size, size);
    g!.save();
    g!.translate(R, R);
    g!.rotate(theta);
    g!.scale(scaleWorld, scaleWorld);
    g!.translate(-tankPos.x, -tankPos.z);
    g!.drawImage(worldCanvas, -HALF_WORLD, -HALF_WORLD, WORLD_SIZE, WORLD_SIZE);
    g!.restore();

    for (const p of pois) {
      const dx = (p.position.x - tankPos.x) * scaleWorld;
      const dz = (p.position.z - tankPos.z) * scaleWorld;
      const ox = dx * cos - dz * sin; // rotate offset into disc space
      const oy = dx * sin + dz * cos;
      if (Math.hypot(ox, oy) > R - mark) rimArrow(Math.atan2(oy, ox));
      else if (p.site.kind === 'landmark') diamond(R + ox, R + oy);
      else dot(R + ox, R + oy);
      inkAndFill(visited.has(p.site.id) ? COLOR.visited : COLOR.site);
    }

    // The tank, at the centre and always pointing up.
    const t = mark * 1.7;
    g!.beginPath();
    g!.moveTo(R, R - t);
    g!.lineTo(R + t * 0.75, R + t * 0.8);
    g!.lineTo(R, R + t * 0.4);
    g!.lineTo(R - t * 0.75, R + t * 0.8);
    g!.closePath();
    g!.lineJoin = 'round';
    g!.lineWidth = 4;
    g!.strokeStyle = COLOR.white;
    g!.stroke();
    g!.fillStyle = COLOR.ink;
    g!.fill();

    // North is world −z: (sinθ, −cosθ) in the disc.
    const nX = R + sin * (R - 10);
    const nY = R - cos * (R - 10);
    g!.beginPath();
    g!.arc(nX, nY, 9, 0, Math.PI * 2);
    g!.fillStyle = COLOR.white;
    g!.fill();
    g!.fillStyle = COLOR.ink;
    g!.font = '900 13px "M PLUS Rounded 1c", system-ui, sans-serif';
    g!.textAlign = 'center';
    g!.textBaseline = 'middle';
    g!.fillText('N', nX, nY + 0.5);
  }

  // First paint (tank at origin, facing north) so the disc isn't blank pre-loop.
  update(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1));

  return { update, setVisited, element: el };
}
