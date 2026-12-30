/**
 * sites.ts — everything that gets a building on the game map: the game-visible
 * projects plus the landmarks, in one shape the world, radar and popup share.
 * Pure data (no game imports).
 */

import { getGameProjects, type PoiBuilding } from './projects';
import { getLandmarks } from './landmarks';
import { PLACES, isSiteBuilding, type Place } from './places';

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
  /** Popup link label; the popup falls back to one for where the link leads. */
  ctaLabel?: string;
  radioLine?: string;
  /** The real company behind a project; the game warns before you shell it. */
  company?: string;
  building: PoiBuilding;
  /** What the building is and what its props mean; scenery fallbacks have none. */
  place?: Place;
}

/** Buildings the map fits readably, projects and landmarks together. */
export const MAX_GAME_SITES = 16;

/**
 * Projects added after links with a `?seed=` were shared. Sites are placed one after
 * the other, so a new one goes last or it moves the others in every old link.
 */
const LATE_JOINERS: readonly string[] = ['benteng'];

const placeOf = (building: PoiBuilding): Place | undefined =>
  isSiteBuilding(building) ? PLACES[building] : undefined;

/** Projects first (data order), then landmarks, then the late joiners in their order. */
export function getGameSites(): Site[] {
  const projects: Site[] = getGameProjects().map((p) => ({
    id: p.id,
    kind: 'project',
    title: p.title,
    blurb: p.blurb,
    tech: p.tech,
    url: p.url,
    ctaLabel: p.ctaLabel,
    radioLine: p.radioLine,
    company: p.company,
    // validateProjects() always fills building in.
    building: p.building ?? 'wrecked-building',
    place: placeOf(p.building ?? 'wrecked-building'),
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
    place: placeOf(l.building),
  }));
  const late = LATE_JOINERS.flatMap((id) => projects.filter((p) => p.id === id));
  return [...projects.filter((p) => !late.includes(p)), ...landmarks, ...late];
}
