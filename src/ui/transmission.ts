/**
 * ui/transmission.ts — which radio line is on the air, and how much of it.
 *
 * The line always belongs to the site the tank is at. Moving on to another site
 * drops the old line at once; driving away from all sites lets it finish. A site
 * speaks once per visit, and not again after its line was shown in full or closed.
 * Pure and driven by the game's clock: radio.ts draws what it says.
 */

import type { RadioCall } from '../types';

const TYPE_CPS = 45; // typewriter chars/second
const HOLD_S = 5.5; // how long the full line stays

export interface OnAir {
  readonly about: string;
  readonly text: string;
  /** Characters of `text` typed so far. */
  readonly typed: number;
}

export interface Transmission {
  /**
   * Advance by `dt` seconds. `call` is the site the tank is at, if any. With
   * `open` false (intro, report) the radio is silent.
   */
  update(dt: number, call: RadioCall | null, open: boolean): void;
  /** A tap: show the whole line, or put a whole line away. */
  tap(): void;
  /** Put the line away for good, however much of it was shown. */
  dismiss(): void;
  readonly onAir: OnAir | null;
}

interface Line {
  siteId: string;
  about: string;
  text: string;
  age: number;
  typed: number;
}

export function createTransmission(): Transmission {
  let line: Line | null = null;
  /** The site of the current visit, once the radio has turned to it. */
  let tuned: string | null = null;
  const heard = new Set<string>();

  function type(l: Line, typed: number): void {
    l.typed = Math.min(l.text.length, typed);
    if (l.typed === l.text.length) heard.add(l.siteId);
  }

  return {
    get onAir() {
      return line;
    },

    update(dt, call, open) {
      if (!open) {
        line = null;
        return;
      }
      if (call && call.siteId !== tuned && call.siteId !== line?.siteId) {
        const { siteId, about, text } = call;
        line = text && !heard.has(siteId) ? { siteId, about, text, age: 0, typed: 0 } : null;
      }
      tuned = call?.siteId ?? null;

      if (!line) return;
      line.age += dt;
      type(line, Math.max(line.typed, Math.floor(line.age * TYPE_CPS)));
      if (line.age > line.text.length / TYPE_CPS + HOLD_S) line = null;
    },

    tap() {
      if (!line) return;
      if (line.typed === line.text.length) {
        line = null;
      } else {
        type(line, line.text.length);
        line.age = line.text.length / TYPE_CPS;
      }
    },

    dismiss() {
      if (line) heard.add(line.siteId);
      line = null;
    },
  };
}
