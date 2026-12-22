/**
 * Load a GLB from public/assets in Node (GLTFLoader.parse needs no DOM for the
 * texture-free assets this project ships), so tests can run against the real
 * terrain and models instead of stand-ins.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const ASSET_DIR = fileURLToPath(new URL('../../public/assets/', import.meta.url));

export async function loadGlb(file: string): Promise<THREE.Group> {
  const buf = readFileSync(`${ASSET_DIR}${file}`);
  const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise<GLTF>((resolve, reject) =>
    new GLTFLoader().parse(data as ArrayBuffer, '', resolve, reject),
  );
  return gltf.scene;
}
