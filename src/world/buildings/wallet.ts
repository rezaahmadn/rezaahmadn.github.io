/** wallet.ts — the three J-Wallet buildings: one bank, its mini branch and its vault. */

import type { Builder } from './types';
import { P } from './palette';

export const buildWalletBank: Builder = (k) => {
  k.box(4, 3, 4, P.stone);
  return { collider: 2.5, clues: [] };
};

export const buildWalletBranch: Builder = (k) => {
  k.box(4, 3, 4, P.stone);
  return { collider: 2.5, clues: [] };
};

export const buildWalletVault: Builder = (k) => {
  k.box(4, 3, 4, P.stone);
  return { collider: 2.5, clues: [] };
};
