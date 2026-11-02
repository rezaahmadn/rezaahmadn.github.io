/**
 * palette.ts — named colours for procedural buildings and props.
 *
 * The earthy/military base tones are the exact base colours of Reza's GLB
 * models (their .mtl Kd values, which are linear), so new buildings sit in the
 * same world. A few accents (lanterns, neon, sakura) are new; they are given in
 * sRGB hex like any CSS colour.
 */

import * as THREE from 'three';

/** A colour from linear RGB (the GLB/.mtl values). */
const lin = (r: number, g: number, b: number): THREE.Color =>
  new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
/** A colour from an sRGB hex literal. */
const hex = (h: number): THREE.Color => new THREE.Color(h);

export const P = {
  // --- Stone, concrete, ground (bank / bunker / relay / command post) -------
  stone: lin(0.6867, 0.624, 0.5029),
  stoneDark: lin(0.4508, 0.3813, 0.2705),
  stoneGrey: lin(0.2664, 0.2664, 0.2961),
  concrete: lin(0.4793, 0.4452, 0.3813),
  concreteMid: lin(0.3231, 0.305, 0.2623),
  concreteDark: lin(0.159, 0.147, 0.1221),
  sand: lin(0.5972, 0.4851, 0.2542),
  khaki: lin(0.4621, 0.3419, 0.159),
  dirt: lin(0.1946, 0.1441, 0.0782),
  gravel: lin(0.2542, 0.2664, 0.2789),
  plaster: lin(0.8714, 0.7913, 0.6445),

  // --- Wood ------------------------------------------------------------------
  wood: lin(0.3916, 0.1812, 0.0482),
  woodDark: lin(0.1559, 0.0685, 0.0194),
  woodPale: hex(0xc9a06a),

  // --- Metal -----------------------------------------------------------------
  steel: lin(0.2582, 0.2789, 0.305),
  steelLight: lin(0.3231, 0.3712, 0.4179),
  gunmetal: lin(0.107, 0.1274, 0.1384),
  darkMetal: lin(0.0423, 0.0467, 0.0545),

  // --- Paint / accents (billboard, relay, command post) ----------------------
  red: lin(0.5776, 0.0203, 0.013),
  redDark: lin(0.2747, 0.0086, 0.006),
  signalRed: lin(0.552, 0.0595, 0.0273),
  orange: lin(0.6939, 0.1441, 0.0242),
  gold: lin(0.7454, 0.4851, 0.0782),
  white: lin(0.807, 0.7758, 0.7011),
  roofTile: lin(0.5271, 0.0931, 0.0482),
  roofSlate: lin(0.1144, 0.147, 0.1714),
  olive: lin(0.1022, 0.147, 0.0452),
  oliveDark: lin(0.0545, 0.0782, 0.0252),
  teal: hex(0x2f7f7a),
  blue: hex(0x3f6fa8),
  indigo: hex(0x26315c),
  plum: hex(0x5a3a66),
  coral: hex(0xc86a52),
  cream: hex(0xe9dcc0),
  yellow: hex(0xe0b23a),

  // --- Glass -----------------------------------------------------------------
  glassDark: lin(0.016, 0.0296, 0.0423),
  glass: lin(0.3467, 0.4793, 0.4508),
  solar: lin(0.016, 0.0369, 0.0782),

  // --- Plants ----------------------------------------------------------------
  leaf: lin(0.1144, 0.2623, 0.0482),
  leafBright: lin(0.1746, 0.3663, 0.0685),
  sakura: hex(0xf0a8c4),
  sakuraDeep: hex(0xd47a9f),
  tomato: hex(0xd4432c),
  tomatoDark: hex(0xa8301f),
} as const;

/** Unlit colours for the glow mesh (windows, lamps, screens, neon). */
export const GLOW = {
  window: hex(0xffd79a),
  windowCool: hex(0xbfe6ff),
  lamp: hex(0xfff0c0),
  lantern: hex(0xff7a45),
  beacon: hex(0xff3b30),
  neonPink: hex(0xff5fae),
  neonCyan: hex(0x5fe8ff),
  screenGreen: hex(0x8dffb8),
  screenBlue: hex(0x7fb6ff),
  gold: hex(0xffd166),
  clockFace: hex(0xfff3d6),
} as const;
