/**
 * ui/report.ts — what a site's card says, worked out from its data (PRD §7.2, §8.4).
 *
 * Pure: popup.ts turns a Report into DOM, tests read it directly.
 */

import type { Site } from '../data/sites';

export interface ReportClue {
  /** Shared by the row in the list and the pin on the portrait. */
  number: number;
  thing: string;
  meaning: string;
}

export type ReportAction =
  | { kind: 'link'; label: string; href: string; newTab: boolean }
  | { kind: 'classified'; label: string }
  | { kind: 'none' };

export interface Report {
  kicker: string;
  title: string;
  blurb: string;
  /** Text alternative of the portrait. */
  portraitAlt: string;
  clues: ReportClue[];
  chipsLabel: string;
  chips: readonly string[];
  action: ReportAction;
}

const KICKER = { project: 'Field report', landmark: 'Intel' } as const;
const CHIPS_LABEL = 'Armament';
const VISIT_LABEL = 'Deploy to project →';
const CLASSIFIED_LABEL = 'Classified, no public link';

function actionOf(site: Site): ReportAction {
  if (site.url) {
    return {
      kind: 'link',
      label: site.ctaLabel ?? VISIT_LABEL,
      href: site.url,
      // mailto: opens the mail app; only web links get a new tab.
      newTab: !site.url.startsWith('mailto:'),
    };
  }
  // A project without a url is internal work; a landmark simply has no link.
  return site.kind === 'project' ? { kind: 'classified', label: CLASSIFIED_LABEL } : { kind: 'none' };
}

export function buildReport(site: Site): Report {
  const { place } = site;
  const clues = (place?.clues ?? []).map((c, i) => ({ number: i + 1, thing: c.thing, meaning: c.meaning }));
  return {
    kicker: place ? `${KICKER[site.kind]} · ${place.name}` : KICKER[site.kind],
    title: site.title,
    blurb: site.blurb,
    portraitAlt: place
      ? `The building you hit: ${place.name}. On site: ${clues.map((c) => `${c.number}, ${c.thing}`).join('; ')}.`
      : `The building you hit: ${site.title}.`,
    clues,
    chipsLabel: site.chipsLabel ?? CHIPS_LABEL,
    chips: site.tech,
    action: actionOf(site),
  };
}
