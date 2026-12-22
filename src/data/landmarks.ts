/**
 * landmarks.ts — map sites that are not projects (pure data, like projects.ts).
 *
 * Each landmark is a building on the game map with a radio line and a popup,
 * shown on the radar and counted in the site tour like a project. Keep this
 * file import-free apart from ./profile (links) and the PoiBuilding type.
 */

import { EMAIL_URL, RESUME_LABEL, RESUME_URL } from './profile';
import type { PoiBuilding } from './projects';

export interface Landmark {
  id: string;
  title: string; // hovering label + popup title
  text: string; // popup body
  radioLine: string; // Commander Reza's proximity quip
  building: PoiBuilding;
  /** Optional chips with their own section label (e.g. the build loop). */
  chips?: string[];
  chipsLabel?: string;
  /** Optional call to action: absolute URL, mailto:, or a root-relative path. */
  url?: string;
  ctaLabel?: string;
}

export const AI_WORKSHOP_TEXT =
  'I build with AI coding agents (Claude Code, Codex) every day, with guardrails: I set the requirements and constraints, an agent drafts one plan per phase that I review, a fresh agent follows one plan exactly and stops at the first mismatch, builds and tests are re-run independently, and releases are gated on tests and my own use.';

export const JAPAN_TEXT =
  'Open to English-speaking roles anywhere in Japan, and to relocating there.';

const LANDMARKS: Landmark[] = [
  {
    id: 'ai-workshop',
    title: 'AI workshop',
    text: AI_WORKSHOP_TEXT,
    radioLine:
      'Assembly line on your flank, five stations: spec, plan, implement, verify, ship. Agents do the legwork, and they stop at the first mismatch. Fire for the briefing. Over.',
    building: 'ai-workshop',
    chips: ['spec', 'plan', 'implement', 'verify', 'ship'],
    chipsLabel: 'BUILD LOOP',
  },
  {
    id: 'resume-post-office',
    title: 'Résumé post office',
    text: 'Pick up my résumé here: my experience and skills in one PDF.',
    radioLine:
      'Post office ahead, with a red mailbox. My résumé is waiting inside, one PDF. Shell it to collect. Over.',
    building: 'post-office',
    url: RESUME_URL,
    ctaLabel: `Open ${RESUME_LABEL} →`,
  },
  {
    id: 'japan-signpost',
    title: 'Japan signpost',
    text: JAPAN_TEXT,
    radioLine:
      'Signpost, soldier, and a packed suitcase. I am open to English-speaking roles anywhere in Japan, and to moving there. Fire for the details. Over.',
    building: 'japan-signpost',
    url: EMAIL_URL,
    ctaLabel: '✉ Open a channel',
  },
];

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

/** Absolute URL, mailto:, or a root-relative path like the résumé PDF. */
function isValidLink(v: string): boolean {
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  try {
    // eslint-disable-next-line no-new
    new URL(v);
    return true;
  } catch {
    return false;
  }
}

/** Drops (with console.error) any landmark missing its text or with a bad link. */
export function validateLandmarks(raw: readonly Landmark[]): Landmark[] {
  return raw.filter((l, i) => {
    const problems: string[] = [];
    if (!isNonEmptyString(l.id)) problems.push('id');
    if (!isNonEmptyString(l.title)) problems.push('title');
    if (!isNonEmptyString(l.text)) problems.push('text');
    if (!isNonEmptyString(l.radioLine)) problems.push('radioLine');
    if (l.url !== undefined && !(isNonEmptyString(l.url) && isValidLink(l.url))) problems.push('url');
    if (l.chips !== undefined && !l.chips.every(isNonEmptyString)) problems.push('chips');
    if (problems.length > 0) {
      console.error(
        `[landmarks] skipping invalid entry at index ${i} (id=${String(l.id)}): bad field(s): ${problems.join(', ')}`,
      );
      return false;
    }
    return true;
  });
}

export function getLandmarks(): Landmark[] {
  return validateLandmarks(LANDMARKS);
}
