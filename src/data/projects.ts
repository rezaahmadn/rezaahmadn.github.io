/**
 * projects.ts — the single source of truth for POIs (PRD §7.3).
 *
 * IMPORTANT: keep this file free of imports from the rest of the app (pure data)
 * so editing it can never break game code. The one exception is ./profile,
 * which is pure data too. Everything downstream (POI count,
 * placement, labels, hit zones, popups) derives from this array.
 *
 * To add a project: append one Project object with at least id/title/blurb/tech/url.
 * `building` is optional — omit it to auto-alternate wrecked-building / low-poly-house.
 * The map fits at most MAX_GAME_PROJECTS buildings; mark extra, classic-page-only
 * entries `gameHidden` (tests enforce the limit).
 */

import { LINKEDIN_URL } from './profile';

/**
 * Buildings a site may use as its POI landmark. The first two are the generic
 * ambience models (the auto-assigned fallback for an entry with no `building`);
 * the next six are Reza's hand-modelled GLBs; the rest are procedural
 * (src/world/buildings/). Each game-visible project should get its own.
 */
export type PoiBuilding =
  | 'wrecked-building'
  | 'low-poly-house'
  | 'low-poly-bank'
  | 'watchtower'
  | 'concrete-bunker'
  | 'relay-station'
  | 'billboard-tower'
  | 'command-post'
  | 'listening-booth'
  | 'fold-hangar'
  | 'arcade-hall'
  | 'office-hq'
  | 'clock-tower'
  | 'water-tower'
  | 'ai-workshop'
  | 'post-office'
  | 'japan-signpost';

export interface Project {
  id: string;
  title: string; // hovering label + popup title
  blurb: string; // 1–2 sentences shown in the popup (SITREP)
  tech: string[]; // chips (ARMAMENT)
  /** "Deploy to project" target. Omit → the popup/classic page show CLASSIFIED
   *  instead of a link (e.g. internal/backend work with nothing public). */
  url?: string;
  building?: PoiBuilding; // omit → auto-alternate wrecked/house by index
  /** Commander Reza's radio quip when the tank first drives near this POI. */
  radioLine?: string;
  /** Hide from the classic page's project list (still a POI in the game) —
   *  e.g. the About-me HQ, which duplicates the classic page's About section. */
  classicHidden?: boolean;
  /** Hide from the game map (still listed on the classic page) — keeps the
   *  number of buildings within MAX_GAME_PROJECTS. */
  gameHidden?: boolean;
  /** Listed first, in a "Featured" group, on the classic page. Needs a `url`. */
  featured?: boolean;
}

/** Buildings the 100×100 terrain fits comfortably (§7.4). */
export const MAX_GAME_PROJECTS = 12;

const PROJECTS: Project[] = [
  {
    id: 'jwallet-mobile',
    title: 'J-Wallet Mobile App',
    blurb:
      'A decentralized wallet and payment app for Indonesia — crypto top-ups, an IDR-backed stablecoin, everyday payments, and withdrawals to local banks and e-wallets. Live on Google Play.',
    tech: ['React Native', 'TypeScript', 'Solana', 'Zustand', 'Fastlane'],
    url: 'https://play.google.com/store/apps/details?id=to.jagad.wallet',
    building: 'low-poly-bank',
    featured: true,
    radioLine:
      "That's J-Wallet HQ, soldier. A crypto wallet for Indonesia — live on Google Play. Fire on it for the field report. Over.",
  },
  {
    id: 'jwallet-miniapp',
    title: 'J-Wallet Telegram Mini App',
    blurb:
      'The mobile wallet ported into a TON-based Telegram Mini App at ~90% feature parity, with a from-scratch Storybook component library and deep Telegram WebApp SDK integration.',
    tech: ['React', 'TypeScript', 'Vite', 'styled-components', 'TON'],
    url: 'https://t.me/JagadWalletBot',
    building: 'watchtower',
    radioLine:
      'Telegram outpost ahead. We rebuilt the entire wallet inside Telegram at ninety percent parity. Shell it for details. Over.',
  },
  {
    id: 'jwallet-backend',
    title: 'J-Wallet Backend',
    blurb:
      'The Node.js/TypeScript engine behind J-Wallet: crypto-to-fiat settlement, payment-link APIs, escrow workers, and bank virtual-account top-ups — with Jest/Supertest coverage.',
    tech: ['Node.js', 'TypeScript', 'Express', 'Prisma', 'Solana'],
    // No public link — internal backend. The popup shows CLASSIFIED instead.
    building: 'concrete-bunker',
    radioLine:
      'That bunker runs the backend — settlements, escrow, payment rails. Rock solid under fire. Take the shot. Over.',
  },
  {
    id: 'easyidrbot',
    title: 'easyIDRBot',
    blurb:
      "A Telegram bot built for the Coinfest Asia web3 conference that became Jagad's ongoing onboarding path — simple service access straight from Telegram.",
    tech: ['TypeScript', 'Telegram Bot API'],
    url: 'https://t.me/easyIDRBot',
    building: 'relay-station',
    radioLine:
      'Comms relay station. Built a Telegram bot for Coinfest Asia — kept serving long after the conference ended. Light it up. Over.',
  },
  {
    id: 'adx-asia-2026',
    title: 'ADX Asia internal apps (2026)',
    blurb:
      'Internal business applications, built end to end from requirements to production: multi-step approval workflows, role-based permissions, an audit trail, PDF/Excel reports and dashboards, plus AI-assisted features.',
    tech: ['React', 'TypeScript', 'Node.js', 'Prisma', 'PostgreSQL'],
    // Internal tools — nothing public to link. The popup shows CLASSIFIED.
    building: 'office-hq',
    radioLine:
      'Back at ADX, second tour. Internal ops apps — approvals, audit trails, dashboards. Contents classified, target still valid. Over.',
  },
  {
    id: 'adx-asia',
    title: 'ADX Asia (2022)',
    blurb:
      'Landing page rework and "Stack", an operations-management app for an out-of-home advertising platform.',
    tech: ['Vue.js', 'SCSS', 'Node.js', 'Firebase'],
    url: 'https://adxasia.co.id/',
    building: 'billboard-tower',
    radioLine:
      'Old ADX garrison, my first tour. Vue.js ops platform and a landing-page rework. One round, on target. Over.',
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
      "That's my HQ, soldier. The full story on your commander is inside. Knock first — with the cannon. Over.",
    classicHidden: true, // the classic page's About section already covers this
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
      'Listening booth ahead. It catches Japanese off the anime feed and decodes it on-device — nothing leaves the booth. Take the shot. Over.',
    featured: true,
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
      'Hangar ahead, doors folding. TrayFold tucks menu-bar clutter away from the notch — no network lines in or out. Knock with the cannon. Over.',
  },
  {
    id: 'dumb-dumb-man',
    title: 'dumb-dumb-man',
    blurb: 'Mobile-first two-player online trap board game.',
    tech: ['Phaser 4', 'React', 'TypeScript'],
    url: 'https://dumb-dumb-man.netlify.app',
    building: 'arcade-hall',
    radioLine:
      "Arcade hall, soldier — watch the floor, it's booby-trapped. A two-player trap board game, built for phones. Fire from range. Over.",
    featured: true,
  },
  {
    id: 'slice',
    title: 'Slice',
    blurb: 'A minimal Pomodoro timer that lives in the macOS menu bar.',
    tech: ['Swift'],
    url: 'https://github.com/rezaahmadn/Slice',
    building: 'clock-tower',
    radioLine:
      'Clock tower, tomato on top. Slice is a Pomodoro timer that lives in the macOS menu bar. Time on target: now. Over.',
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
      "Water tower ahead. pour runs one anonymous, append-only timeline on Cloudflare Workers — what's poured in stays in. Fire away. Over.",
  },
  // --- Classic page only (gameHidden): smaller builds that don't need a building.
  {
    id: 'expense-budget-visualizer',
    title: 'Expense & Budget Visualizer',
    blurb:
      'Track daily expenses against a budget limit and see spending by category in a chart. Runs entirely in the browser.',
    tech: ['JavaScript', 'Chart.js', 'HTML', 'CSS'],
    url: 'https://rezaahmadn.github.io/expense-budget-visualizer/',
    gameHidden: true,
  },
  {
    id: 'brickgame',
    title: 'Brick Game',
    blurb: 'A classic brick-breaker playable in the browser.',
    tech: ['JavaScript', 'p5.js'],
    url: 'https://rezaahmadn.github.io/brickGame/',
    gameHidden: true,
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
 * what the terrain comfortably fits (§7.4). Exported so it can be unit-tested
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
      `[projects] ${onMap} POIs exceeds the ~${MAX_GAME_PROJECTS} the 100×100 terrain fits comfortably; mark some gameHidden or use a larger terrain export.`,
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

/**
 * Projects for the classic page (everything not classicHidden), split into the
 * featured group and the rest. Both keep PROJECTS order.
 */
export function getClassicProjects(): { featured: Project[]; others: Project[] } {
  const listed = getProjects().filter((p) => !p.classicHidden);
  return {
    featured: listed.filter((p) => p.featured),
    others: listed.filter((p) => !p.featured),
  };
}
