/**
 * ui/minimap.ts — the round map in the top right corner (PRD §8.2).
 *
 * It stands still, turned like the camera, which never turns either: what is up on
 * the screen is up on the map. The whole world fits, so only the tank moves.
 *   - the ground is a picture painted once in flat colours from ctx.sampleGround,
 *     the higher the lighter, with the roads on top;
 *   - a dashed line runs where the tank has to stop, darker ground beyond it;
 *   - every site is a red mark, yellow once visited: a dot for a project, a
 *     diamond for a landmark;
 *   - the navy arrow is the tank, pointing the way it faces. In a far corner of the
 *     square world, outside the round map, it waits on the rim.
 *
 * Per frame only cheap work happens (one image and a few marks).
 */

import * as THREE from 'three';
import type { GameContext, MinimapSystem, PlacedPOI } from '../types';
import { CAMERA_OFFSET, WATER_LEVEL, WORLD_BOUND, WORLD_SIZE } from '../config';
import type { RoadLayout } from '../world/roads';

/** World units between ground samples, taken once. */
const CELL = 0.7;
const GRID = Math.round(WORLD_SIZE / CELL);
const PPU = 5; // px per world unit in the picture of the world
/** World units from the middle of the world to the rim: the border just shows. */
const VIEW_RADIUS = WORLD_BOUND + 3;
/** Turns the way the camera looks to the top of the map. */
const TURN = -Math.PI / 2 - Math.atan2(-CAMERA_OFFSET.z, -CAMERA_OFFSET.x);
/** The picture spans the whole terrain. */
const HALF_WORLD = WORLD_SIZE / 2;
/** Ground this close above the water is drawn as beach. */
const BEACH_RISE = 0.45;
/** Wider than life, so that roads and the border read at this scale. */
const ROAD_WIDTH = 3.4;
const BORDER_WIDTH = 1.3;
const BORDER_DASH = [5, 3.25];
/** Steeper ground than this (the normal's y) is drawn dark. */
const BANK_NORMAL = 0.93;

const COLOR = {
  /** Ground from each height up. */
  land: [[-Infinity, '#4db547'], [0.6, '#5cc04b'], [2, '#78cb50'], [3.6, '#9bd45a']] as const,
  bank: '#3f9c3f',
  beyond: '#3d9444',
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

  const cos = Math.cos(TURN);
  const sin = Math.sin(TURN);
  /** World offset from the middle → offset on the map. */
  const onMap = (x: number, z: number): { x: number; y: number } => ({
    x: (x * cos - z * sin) * scaleWorld,
    y: (x * sin + z * cos) * scaleWorld,
  });

  const ground = document.createElement('canvas');
  ground.width = canvas.width;
  ground.height = canvas.height;
  paintGround();

  /** The world's picture, turned and scaled to the map. */
  function paintGround(): void {
    const world = document.createElement('canvas');
    world.width = world.height = WORLD_SIZE * PPU;
    paintWorld(world);
    const c = ground.getContext('2d');
    if (!c) throw new Error('[minimap] ground 2D context unavailable');
    c.imageSmoothingQuality = 'high';
    // The corners are cut off by hud.css.
    c.fillStyle = COLOR.beyond;
    c.fillRect(0, 0, ground.width, ground.height);
    c.translate(ground.width / 2, ground.height / 2);
    c.rotate(TURN);
    c.scale(scaleWorld * dpr, scaleWorld * dpr);
    c.drawImage(world, -HALF_WORLD, -HALF_WORLD, WORLD_SIZE, WORLD_SIZE);
  }

  /** Pixel (0,0) is the world's (-x, -z) corner. */
  function paintWorld(c: HTMLCanvasElement): void {
    const w = c.getContext('2d');
    if (!w) throw new Error('[minimap] world 2D context unavailable');
    w.fillStyle = COLOR.beyond;
    w.fillRect(0, 0, c.width, c.height);

    const px = (v: number): number => (v + HALF_WORLD) * PPU;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const x = -HALF_WORLD + (i + 0.5) * CELL;
        const z = -HALF_WORLD + (j + 0.5) * CELL;
        if (Math.max(Math.abs(x), Math.abs(z)) > WORLD_BOUND) continue;
        const { height, normal } = ctx.sampleGround(x, z);
        if (height < WATER_LEVEL) w.fillStyle = COLOR.water;
        else if (height < WATER_LEVEL + BEACH_RISE) w.fillStyle = COLOR.sand;
        else if (normal.y < BANK_NORMAL) w.fillStyle = COLOR.bank;
        else for (const [from, tone] of COLOR.land) if (height >= from) w.fillStyle = tone;
        w.fillRect(px(x - CELL / 2), px(z - CELL / 2), CELL * PPU + 0.5, CELL * PPU + 0.5);
      }
    }

    w.lineCap = 'round';
    w.lineJoin = 'round';
    w.strokeStyle = COLOR.road;
    w.lineWidth = ROAD_WIDTH * PPU;
    for (const { points } of roads?.paths ?? []) {
      w.beginPath();
      for (const p of points) w.lineTo(px(p.x), px(p.z));
      w.stroke();
    }

    w.strokeStyle = COLOR.white;
    w.lineWidth = BORDER_WIDTH * PPU;
    w.lineCap = 'butt';
    w.setLineDash(BORDER_DASH.map((d) => d * PPU));
    // A dash turns every corner, as on the ground.
    w.lineDashOffset = (BORDER_DASH[0] / 2) * PPU;
    w.strokeRect(px(-WORLD_BOUND), px(-WORLD_BOUND), 2 * WORLD_BOUND * PPU, 2 * WORLD_BOUND * PPU);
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

  function update(tankPos: THREE.Vector3, forward: THREE.Vector3): void {
    g!.drawImage(ground, 0, 0, size, size);

    for (const p of pois) {
      const at = onMap(p.position.x, p.position.z);
      if (p.site.kind === 'landmark') diamond(R + at.x, R + at.y);
      else dot(R + at.x, R + at.y);
      inkAndFill(visited.has(p.site.id) ? COLOR.visited : COLOR.site);
    }

    const t = mark * 1.9;
    const at = onMap(tankPos.x, tankPos.z);
    const pull = Math.min(1, (R - t) / Math.max(1e-3, Math.hypot(at.x, at.y)));
    const facing = onMap(forward.x, forward.z);
    g!.save();
    g!.translate(R + at.x * pull, R + at.y * pull);
    g!.rotate(Math.atan2(facing.y, facing.x) + Math.PI / 2);
    g!.beginPath();
    g!.moveTo(0, -t);
    g!.lineTo(t * 0.75, t * 0.8);
    g!.lineTo(0, t * 0.4);
    g!.lineTo(-t * 0.75, t * 0.8);
    g!.closePath();
    g!.restore();
    g!.lineJoin = 'round';
    g!.lineWidth = 4;
    g!.strokeStyle = COLOR.white;
    g!.stroke();
    g!.fillStyle = COLOR.ink;
    g!.fill();
  }

  // First paint (tank at origin, facing north) so the disc isn't blank pre-loop.
  update(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1));

  return { update, setVisited, element: el };
}
