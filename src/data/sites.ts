/**
 * sites.ts — everything that gets a building on the game map: the game-visible
 * projects plus the landmarks, in one shape the world, radar and popup share.
 * Pure data (no game imports).
 */

import { getGameProjects, type PoiBuilding } from './projects';
import { getLandmarks } from './landmarks';

export type SiteKind = 'project' | 'landmark';

export interface Site {
  id: string;
  kind: SiteKind;
  title: string; // hovering label + popup title
  blurb: string; // popup body
  tech: string[]; // chips (may be empty)
  /** Popup heading over the chips; the popup falls back to ARMAMENT. */
  chipsLabel?: string;
  /** Popup link. Projects without one show CLASSIFIED; landmarks show nothing. */
  url?: string;
  /** Popup link label; the popup falls back to "Deploy to project →". */
  ctaLabel?: string;
  radioLine?: string;
  building: PoiBuilding;
}

/** Buildings the 100×100 terrain fits readably, projects and landmarks together. */
export const MAX_GAME_SITES = 15;

/** Projects first (data order), then landmarks. */
export function getGameSites(): Site[] {
  const projects: Site[] = getGameProjects().map((p) => ({
    id: p.id,
    kind: 'project',
    title: p.title,
    blurb: p.blurb,
    tech: p.tech,
    url: p.url,
    radioLine: p.radioLine,
    // validateProjects() always fills building in.
    building: p.building ?? 'wrecked-building',
  }));
  const landmarks: Site[] = getLandmarks().map((l) => ({
    id: l.id,
    kind: 'landmark',
    title: l.title,
    blurb: l.text,
    tech: l.chips ?? [],
    chipsLabel: l.chipsLabel,
    url: l.url,
    ctaLabel: l.ctaLabel,
    radioLine: l.radioLine,
    building: l.building,
  }));
  return [...projects, ...landmarks];
}
