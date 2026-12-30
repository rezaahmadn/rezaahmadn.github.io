/**
 * ui/report.ts — what a site's card says, worked out from its data (PRD §7.2, §8.4).
 *
 * Pure: popup.ts turns a Report into DOM, tests read it directly.
 */

import type { Site } from '../data/sites';
import type { IconName } from './icons';

export interface ReportClue {
  /** Shared by the row in the list and the block on the picture. */
  number: number;
  thing: string;
  meaning: string;
}

export type ReportAction =
  | { kind: 'link'; label: string; icon: IconName; href: string; newTab: boolean }
  | { kind: 'classified'; label: string }
  | { kind: 'none' };

/** The line under the clues: what a project is built with, or steps in their order. */
export type ReportTech =
  | { kind: 'built'; text: string }
  | { kind: 'steps'; label: string; steps: readonly string[] }
  | { kind: 'none' };

export interface Report {
  /** The building's name, for the sign on its picture. Empty for a scenery building. */
  place: string;
  title: string;
  blurb: string;
  /** Text alternative of the picture. */
  pictureAlt: string;
  clues: ReportClue[];
  tech: ReportTech;
  action: ReportAction;
}

/** What the button says, by where the link leads. A `ctaLabel` in the data goes before it. */
const LABEL_BY_HOST: Readonly<Record<string, string>> = {
  'github.com': 'View on GitHub',
  'play.google.com': 'Open Google Play',
  't.me': 'Open in Telegram',
  'www.linkedin.com': 'View LinkedIn',
};
const VISIT_LABEL = 'Visit website';
const CLASSIFIED_LABEL = 'Classified, no public link';
/** projects.ts wants a tech entry for every site; the HQ, which is not a build, has this one. */
const NOT_A_BUILD = 'About me';

function iconOf(url: string): IconName {
  if (url.startsWith('mailto:')) return 'mail';
  return url.endsWith('.pdf') ? 'page' : 'right';
}

function actionOf(site: Site): ReportAction {
  if (site.url) {
    return {
      kind: 'link',
      // The data still marks some labels with an arrow or a letter; the icon does that here.
      label: site.ctaLabel ?? LABEL_BY_HOST[new URL(site.url).host] ?? VISIT_LABEL,
      icon: iconOf(site.url),
      href: site.url,
      // mailto: opens the mail app; only web links get a new tab.
      newTab: !site.url.startsWith('mailto:'),
    };
  }
  // A project without a url is internal work; a landmark simply has no link.
  return site.kind === 'project' ? { kind: 'classified', label: CLASSIFIED_LABEL } : { kind: 'none' };
}

function techOf({ tech, chipsLabel }: Site): ReportTech {
  if (tech.length === 0 || tech[0] === NOT_A_BUILD) return { kind: 'none' };
  if (chipsLabel) {
    return { kind: 'steps', label: chipsLabel[0] + chipsLabel.slice(1).toLowerCase(), steps: tech };
  }
  return { kind: 'built', text: `Built with ${tech.join(', ')}` };
}

export function buildReport(site: Site): Report {
  const { place } = site;
  const clues = (place?.clues ?? []).map((c, i) => ({ number: i + 1, thing: c.thing, meaning: c.meaning }));
  return {
    place: place?.name ?? '',
    title: site.title,
    blurb: site.blurb,
    pictureAlt: place
      ? `The building you hit: ${place.name}. On site: ${clues.map((c) => `${c.number}, ${c.thing}`).join('; ')}.`
      : `The building you hit: ${site.title}.`,
    clues,
    tech: techOf(site),
    action: actionOf(site),
  };
}
