/**
 * projects.ts — the single source of truth for POIs (PRD §7.3).
 *
 * IMPORTANT: keep this file free of imports from the rest of the app (pure data)
 * so editing it can never break game code. The exceptions are ./profile and
 * ./places, which are pure data too. Everything downstream (POI count,
 * placement, labels, hit zones, popups) derives from this array.
 *
 * To add a project: append one Project object with at least id/title/blurb/tech/url.
 * `building` is optional — omit it to auto-alternate wrecked-building / low-poly-house.
 * Every entry is in the game. The résumé page lists only the work for a company
 * (entries with `company`). The map fits at most MAX_GAME_PROJECTS buildings; mark
 * extra entries `gameHidden` (tests enforce the limit).
 */

import type { SiteBuilding } from './places';
import { LINKEDIN_URL } from './profile';

/** Scenery models: the fallback for an entry with no `building` of its own. */
export type SceneryBuilding = 'wrecked-building' | 'low-poly-house';

/** Every building a site may use. Site buildings are described in ./places. */
export type PoiBuilding = SceneryBuilding | SiteBuilding;

export interface Project {
  id: string;
  title: string; // hovering label + popup title
  blurb: string; // 1–2 sentences shown in the popup (SITREP)
  tech: string[]; // chips (ARMAMENT)
  /** Where the button on the card leads. Omit → the popup/résumé page show CLASSIFIED
   *  instead of a link (e.g. internal/backend work with nothing public). */
  url?: string;
  /** Words on that button, at most 17 characters. Omit → they follow from the url (ui/report.ts). */
  ctaLabel?: string;
  building?: PoiBuilding; // omit → auto-alternate wrecked/house by index
  /** Commander Reza's radio quip when the tank first drives near this POI. */
  radioLine?: string;
  /** The real company this was built for. It puts the project on the résumé page
   *  too, and aiming at its building in the game shows a warning. */
  company?: string;
  /** Hide from the game map: keeps the buildings within MAX_GAME_PROJECTS. */
  gameHidden?: boolean;
}

/** Buildings the map fits comfortably (§7.4). */
export const MAX_GAME_PROJECTS = 13;

const PROJECTS: Project[] = [
  {
    id: 'jwallet-mobile',
    title: 'J-Wallet Mobile App',
    blurb:
      'A decentralized wallet and payment app for Indonesia — crypto top-ups, an IDR-backed stablecoin, everyday payments, and withdrawals to local banks and e-wallets. Released on Google Play.',
    tech: ['React Native', 'TypeScript', 'Solana', 'Zustand', 'Fastlane'],
    url: 'https://play.google.com/store/apps/details?id=to.jagad.wallet',
    building: 'wallet-bank',
    company: 'Jagad',
    radioLine:
      "Bank, main branch, the one with a wallet on the roof. That's J-Wallet, a wallet and payment app for Indonesia, released on Google Play. Friendly ground, so aim gently. Over.",
  },
  {
    id: 'jwallet-miniapp',
    title: 'J-Wallet Telegram Mini App',
    blurb:
      'The mobile wallet ported into a TON-based Telegram Mini App at ~90% feature parity, with a from-scratch Storybook component library and deep Telegram WebApp SDK integration.',
    tech: ['React', 'TypeScript', 'Vite', 'styled-components', 'TON'],
    url: 'https://t.me/JagadWalletBot',
    building: 'wallet-branch',
    company: 'Jagad',
    radioLine:
      'Bank, mini branch, the one with the paper plane. Same wallet, now inside Telegram, at about ninety percent feature parity. Friendly, so aim gently. Over.',
  },
  {
    id: 'jwallet-backend',
    title: 'J-Wallet Backend',
    blurb:
      'The Node.js/TypeScript engine behind J-Wallet: crypto-to-fiat settlement, payment-link APIs, escrow workers, and bank virtual-account top-ups — with Jest/Supertest coverage.',
    tech: ['Node.js', 'TypeScript', 'Express', 'Prisma', 'Solana'],
    // No public link — internal backend. The popup shows CLASSIFIED instead.
    building: 'wallet-vault',
    company: 'Jagad',
    radioLine:
      "That's the bank vault, soldier. Behind the vault door sits the engine of J-Wallet: escrow workers and crypto-to-fiat settlement. Friendly walls. Over.",
  },
  {
    id: 'easyidrbot',
    title: 'easyIDRBot',
    blurb:
      "A Telegram bot built for the Coinfest Asia web3 conference that became Jagad's onboarding path — simple service access straight from Telegram.",
    tech: ['TypeScript', 'Telegram Bot API'],
    url: 'https://t.me/easyIDRBot',
    building: 'bot-station',
    company: 'Jagad',
    radioLine:
      "Robot radio station ahead, under the tall mast. The robot is a Telegram bot made for the Coinfest Asia conference, and it outlived the event as Jagad's onboarding path. It's friendly. Over.",
  },
  {
    id: 'adx-asia-2026',
    title: 'ADX Asia internal apps (2026)',
    blurb:
      'Internal business applications, built end to end from requirements to production: multi-step approval workflows, role-based permissions, an audit trail, PDF/Excel reports and dashboards, plus AI-assisted features.',
    tech: ['React', 'TypeScript', 'Node.js', 'Prisma', 'PostgreSQL'],
    // Internal tools — nothing public to link. The popup shows CLASSIFIED.
    building: 'office-hq',
    company: 'ADX Asia',
    radioLine:
      'ADX head office, the one with the billboard on the roof. Their trade is out-of-home advertising. Inside: internal apps for approvals, permissions and reports. Classified, and friendly. Over.',
  },
  {
    id: 'adx-asia',
    title: 'ADX Asia (2022)',
    blurb:
      'Landing page rework and "Stack", an operations-management app for an out-of-home advertising platform.',
    tech: ['Vue.js', 'SCSS', 'Node.js', 'Firebase'],
    url: 'https://adxasia.co.id/',
    building: 'billboard-yard',
    company: 'ADX Asia',
    radioLine:
      'Billboard yard, soldier. ADX Asia, 2022: billboards, videotrons, balihos. The crates are Stack, their operations app, and the fresh poster is the landing page rework. Friendly ground. Over.',
  },
  {
    id: 'commander-hq',
    title: 'Commander HQ — About Reza',
    blurb:
      'Software engineer with 4+ years across web and mobile. I ship features end to end — React Native and React/TypeScript frontends, Node.js backends. This world is my portfolio; the tank is a bonus.',
    tech: ['About me'],
    url: LINKEDIN_URL,
    building: 'command-post',
    radioLine:
      "That's my command post, soldier. Four stripes for four-plus years across web and mobile, shipped end to end. Knock first, with the cannon. Over.",
  },
  {
    id: 'kikitori',
    title: 'kikitori',
    blurb:
      'Look up Japanese vocabulary while watching anime: Chrome extension + local whisper.cpp companion, 100% on-device.',
    tech: ['TypeScript', 'Rust', 'whisper.cpp'],
    url: 'https://rezaahmadn.github.io/kikitori/',
    building: 'listening-booth',
    radioLine:
      'Listening booth ahead, TV on the counter. kikitori looks up Japanese words while you watch anime, and nothing leaves your own device. Take the shot. Over.',
  },
  {
    id: 'trayfold',
    title: 'TrayFold',
    blurb:
      'Windows-style system tray for the macOS menu bar on notched MacBooks. Accessibility-only, no network.',
    tech: ['Swift'],
    url: 'https://github.com/rezaahmadn/TrayFold',
    building: 'fold-hangar',
    radioLine:
      'Folding hangar, black notch over the door. TrayFold gives notched MacBooks a Windows-style tray in the menu bar, no network needed. Knock with the cannon. Over.',
  },
  {
    id: 'dumb-dumb-man',
    title: 'dumb-dumb-man',
    blurb: 'Mobile-first two-player online trap board game.',
    tech: ['Phaser 4', 'React', 'TypeScript'],
    url: 'https://dumb-dumb-man.netlify.app',
    ctaLabel: 'Play the game',
    building: 'arcade-hall',
    radioLine:
      'Arcade hall, soldier, and mind the trapdoor. dumb-dumb-man is a two-player online board game full of traps, made for phones first. Fire from range. Over.',
  },
  {
    id: 'slice',
    title: 'Slice',
    blurb: 'A minimal Pomodoro timer that lives in the macOS menu bar.',
    tech: ['Swift'],
    url: 'https://github.com/rezaahmadn/Slice',
    building: 'clock-tower',
    radioLine:
      'Clock tower, tomato on the roof. Slice is a minimal Pomodoro timer that lives in the macOS menu bar. Time on target: now. Over.',
  },
  {
    id: 'pour',
    title: 'pour',
    blurb:
      'A quiet place to write anything: public, anonymous, append-only posts on one shared, hash-chained timeline. Runs on Cloudflare Workers.',
    tech: ['TypeScript', 'Hono', 'Cloudflare Workers', 'D1'],
    url: 'https://github.com/rezaahmadn/pour',
    building: 'water-tower',
    radioLine:
      'Water tower ahead, with a chain around it. pour is one shared, anonymous timeline: posts go in and stay in. Fire away. Over.',
  },
  {
    id: 'benteng',
    title: 'Benteng',
    blurb:
      'A 3D tank game: guard a nuclear bomb behind a brick wall from 20 enemy tanks per stage, alone or with a friend. Plays in the browser, also on phones.',
    tech: ['Godot', 'GDScript', 'WebAssembly'],
    url: 'https://rezaahmadn.itch.io/benteng',
    ctaLabel: 'Play the game',
    building: 'brick-fort',
    radioLine:
      "Brick fort ahead, with a nuclear bomb in the yard. That's Benteng, my 3D tank game: hold off twenty tanks, alone or with a friend. You know the drill. Over.",
  },
];

const BUILDINGS: Array<NonNullable<Project['building']>> = ['wrecked-building', 'low-poly-house'];

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isValidUrl(v: unknown): boolean {
  if (!isNonEmptyString(v)) return false;
  try {
    // eslint-disable-next-line no-new
    new URL(v);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates an arbitrary project list (pure — no module state). Invalid entries
 * are console.error'd and skipped rather than crashing the world. Missing
 * `building` is auto-alternated by (surviving) index. Warns if the count exceeds
 * what the map comfortably fits (§7.4). Exported so it can be unit-tested
 * against deliberately-malformed input without touching the real data.
 */
export function validateProjects(raw: readonly Project[]): Project[] {
  const valid: Project[] = [];

  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const problems: string[] = [];
    if (!isNonEmptyString(p.id)) problems.push('id');
    if (!isNonEmptyString(p.title)) problems.push('title');
    if (!isNonEmptyString(p.blurb)) problems.push('blurb');
    if (!Array.isArray(p.tech) || p.tech.length === 0 || !p.tech.every(isNonEmptyString))
      problems.push('tech');
    // url is optional (absent → CLASSIFIED in the UI), but if present it must parse.
    if (p.url !== undefined && !isValidUrl(p.url)) problems.push('url');

    if (problems.length > 0) {
      console.error(
        `[projects] skipping invalid entry at index ${i} (id=${String(p.id)}): bad field(s): ${problems.join(', ')}`,
      );
      continue;
    }

    // radioLine is optional flavor — a bad one is stripped (with a warning),
    // never grounds for skipping the whole project.
    let radioLine = p.radioLine;
    if (radioLine !== undefined && !isNonEmptyString(radioLine)) {
      console.warn(
        `[projects] entry "${p.id}": ignoring empty/invalid radioLine`,
      );
      radioLine = undefined;
    }

    const idx = valid.length;
    valid.push({
      ...p,
      radioLine,
      building: p.building ?? BUILDINGS[idx % BUILDINGS.length],
    });
  }

  if (valid.length === 0) {
    console.error('[projects] no valid projects — the world will have no POIs.');
  }
  const onMap = valid.filter((p) => !p.gameHidden).length;
  if (onMap > MAX_GAME_PROJECTS) {
    console.warn(
      `[projects] ${onMap} POIs exceeds the ~${MAX_GAME_PROJECTS} the map fits comfortably; mark some gameHidden.`,
    );
  }

  return valid;
}

/**
 * Returns the validated real project list (§7.3). Thin wrapper over
 * validateProjects so game code has a zero-argument entry point.
 */
export function getProjects(): Project[] {
  return validateProjects(PROJECTS);
}

/** Projects that get a building on the game map (everything not gameHidden). */
export function getGameProjects(): Project[] {
  return getProjects().filter((p) => !p.gameHidden);
}

/** Projects for the résumé page: what was built for a company. The rest is in the game only. */
export function getClassicProjects(): Project[] {
  return getProjects().filter((p) => p.company);
}
