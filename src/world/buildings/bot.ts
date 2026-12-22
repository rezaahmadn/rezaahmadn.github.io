/** bot.ts — easyIDRBot: a radio station shaped like a robot. */

import type { Builder } from './types';
import { P } from './palette';

export const buildBotStation: Builder = (k) => {
  k.box(4, 3, 4, P.stone);
  return { collider: 2.5, clues: [] };
};
