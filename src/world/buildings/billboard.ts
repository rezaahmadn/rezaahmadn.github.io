/** billboard.ts — ADX Asia (2022): a billboard yard. */

import type { Builder } from './types';
import { P } from './palette';

export const buildBillboardYard: Builder = (k) => {
  k.box(4, 3, 4, P.stone);
  return { collider: 2.5, clues: [] };
};
