import { describe, it, expect } from 'vitest';
import type { RadioCall } from '../src/types';
import { createTransmission } from '../src/ui/transmission';

const LONG = 60; // seconds: enough to type and hold any line
const bank: RadioCall = { siteId: 'bank', about: 'Bank', text: 'Bank ahead, fire at will. Over.' };
const tower: RadioCall = { siteId: 'tower', about: 'Clock tower', text: 'Clock tower, tomato on the roof. Over.' };

describe('radio transmission', () => {
  /** Runs `seconds` of frames, checking that the radio only ever speaks about `call`. */
  function run(t: ReturnType<typeof createTransmission>, seconds: number, call: RadioCall | null, open = true): void {
    for (let s = 0; s < seconds; s += 0.05) {
      t.update(0.05, call, open);
      if (call && t.onAir) expect(t.onAir.about).toBe(call.about);
    }
  }

  it('types the line of the site the tank is at, holds it, then goes', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    expect(t.onAir?.about).toBe('Bank');
    expect(t.onAir?.typed).toBeLessThan(bank.text!.length);
    run(t, 3, bank);
    expect(t.onAir?.typed).toBe(bank.text!.length);
    run(t, LONG, bank);
    expect(t.onAir).toBeNull();
  });

  it('switches to another site in the same frame', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    t.update(0.01, tower, true);
    expect(t.onAir?.about).toBe('Clock tower');
  });

  it('drops the old line even when the new site has nothing to say', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    t.update(0.01, { siteId: 'mute', about: 'Mute' }, true);
    expect(t.onAir).toBeNull();
  });

  it('finishes the line when the tank leaves all sites, then goes', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    run(t, 3, null);
    expect(t.onAir?.typed).toBe(bank.text!.length);
    run(t, LONG, null);
    expect(t.onAir).toBeNull();
  });

  it('plays a line again only if it was cut off', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    run(t, LONG, tower);
    run(t, 0.2, bank); // was cut off
    expect(t.onAir?.about).toBe('Bank');
    run(t, LONG, bank);
    run(t, 0.2, tower); // was shown in full
    expect(t.onAir).toBeNull();
  });

  it('is silent while a report is open and does not start over after it', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    t.update(0.01, bank, false);
    expect(t.onAir).toBeNull();
    run(t, 1, bank);
    expect(t.onAir).toBeNull();
  });

  it('waits for the intro to end', () => {
    const t = createTransmission();
    run(t, 5, bank, false);
    expect(t.onAir).toBeNull();
    run(t, 0.2, bank);
    expect(t.onAir?.about).toBe('Bank');
  });

  it('a tap completes the line, a second one puts it away', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    t.tap();
    expect(t.onAir?.typed).toBe(bank.text!.length);
    t.tap();
    expect(t.onAir).toBeNull();
    run(t, 1, bank);
    expect(t.onAir).toBeNull();
  });

  it('closing puts a line away for good, also in the middle of it', () => {
    const t = createTransmission();
    run(t, 0.2, bank);
    t.dismiss();
    expect(t.onAir).toBeNull();
    run(t, 1, bank);
    run(t, 1, tower);
    run(t, 1, bank);
    expect(t.onAir).toBeNull();
  });
});
