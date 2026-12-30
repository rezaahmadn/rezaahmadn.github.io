/**
 * places.ts — what each site's building is, and what the things on it mean.
 *
 * This is the link between a building and its project. The builder in
 * src/world/buildings/ models every clue below and reports where it stands, the
 * popup numbers the clues on a photo of the building, and tests fail if the two
 * drift apart. Pure data: no imports from the game.
 *
 * Every `meaning` must restate a fact from the site's own blurb or tech list, or
 * say what the company does, as its own website puts it.
 */

/** One thing you can see on the building, and the project fact it stands for. */
export interface Clue {
  thing: string;
  meaning: string;
}

export interface Place {
  /** What the building is, as the popup and radio name it. */
  name: string;
  /** The name painted large on the building. */
  sign: string;
  clues: readonly [Clue, Clue, ...Clue[]];
}

export const PLACES = {
  'wallet-bank': {
    name: 'Bank, main branch',
    sign: 'J-WALLET',
    clues: [
      { thing: 'Giant phone', meaning: 'The app itself, released on Google Play' },
      { thing: 'Coins dropping into a wallet', meaning: 'Crypto top-ups and an IDR-backed stablecoin' },
      { thing: 'Shop counter with a scan code', meaning: 'Everyday payments' },
      { thing: 'Cash machine', meaning: 'Withdrawals to local banks and e-wallets' },
    ],
  },
  'wallet-branch': {
    name: 'Bank, mini branch',
    sign: 'J-WALLET MINI',
    clues: [
      { thing: 'Small copy of the bank', meaning: 'The mobile wallet again, at ~90% feature parity' },
      { thing: 'Paper plane', meaning: 'It opens inside Telegram, on TON' },
      { thing: 'Shelf of matching parts', meaning: 'A component library built from scratch in Storybook' },
    ],
  },
  'wallet-vault': {
    name: 'Bank vault',
    sign: 'J-WALLET BACKEND',
    clues: [
      { thing: 'Vault door', meaning: 'The escrow workers' },
      { thing: 'Conveyor: coins in, cash out', meaning: 'Crypto-to-fiat settlement' },
      { thing: 'Server racks', meaning: 'The Node.js and TypeScript services behind the wallet' },
    ],
  },
  'bot-station': {
    name: 'Robot radio station',
    sign: 'easyIDRBot',
    clues: [
      { thing: 'The robot', meaning: 'A Telegram bot, built with the Telegram Bot API' },
      { thing: 'Conference gate', meaning: 'Made for the Coinfest Asia web3 conference' },
      { thing: 'Radio mast', meaning: "It outlived the event as Jagad's onboarding path" },
    ],
  },
  'office-hq': {
    name: 'ADX head office',
    sign: 'ADX ASIA',
    clues: [
      { thing: 'Billboard on the roof', meaning: "ADX's trade: out-of-home advertising" },
      { thing: 'Giant approval stamp', meaning: 'Multi-step approval workflows' },
      { thing: 'Gate and guard booth', meaning: 'Role-based permissions' },
      { thing: 'Videotron with charts', meaning: 'Reports and dashboards' },
    ],
  },
  'billboard-yard': {
    name: 'Billboard yard',
    sign: 'ADX ASIA',
    clues: [
      { thing: 'Billboard, videotron, baliho', meaning: "ADX's trade: out-of-home advertising" },
      { thing: 'Crates marked STACK', meaning: '"Stack", its operations-management app' },
      { thing: 'Fresh poster going up', meaning: 'The landing page rework' },
    ],
  },
  'command-post': {
    name: 'Command post',
    sign: 'COMMANDER HQ',
    clues: [
      { thing: 'Four stripes', meaning: '4+ years as a software engineer' },
      { thing: 'Phone and monitor', meaning: 'Mobile and web, shipped end to end' },
      { thing: 'Radio mast', meaning: 'Where the radio messages in this game come from' },
    ],
  },
  'listening-booth': {
    name: 'Listening booth',
    sign: 'kikitori',
    clues: [
      { thing: 'TV on the counter', meaning: 'Look up words while you watch anime' },
      { thing: 'Listening horn', meaning: 'A local whisper.cpp companion' },
      { thing: 'Locked box, no cable out', meaning: 'Everything runs on your own device' },
    ],
  },
  'fold-hangar': {
    name: 'Folding hangar',
    sign: 'TrayFold',
    clues: [
      { thing: 'Black notch over the door', meaning: 'Made for MacBooks with a notch' },
      { thing: 'Icons on a folding tray', meaning: 'Menu bar icons, tucked away like a Windows tray' },
      { thing: 'Unplugged cable', meaning: 'It never uses the network' },
    ],
  },
  'arcade-hall': {
    name: 'Arcade hall',
    sign: 'DUMB-DUMB-MAN',
    clues: [
      { thing: 'Trapdoor in the floor', meaning: 'The board is full of traps' },
      { thing: 'Two linked cabinets', meaning: 'Two players, online' },
      { thing: 'Phone-shaped door', meaning: 'Designed for phones first' },
    ],
  },
  'clock-tower': {
    name: 'Clock tower',
    sign: 'SLICE',
    clues: [
      { thing: 'Tomato on the roof', meaning: 'Pomodoro is Italian for tomato' },
      { thing: 'Slice pulled out of the clock', meaning: 'One focus session on the timer' },
      { thing: 'Menu bar under the clock', meaning: 'It lives in the macOS menu bar' },
    ],
  },
  'water-tower': {
    name: 'Water tower',
    sign: 'pour',
    clues: [
      { thing: 'Pipe that only pours in', meaning: 'Append-only: posts go in and stay in' },
      { thing: 'Chain around the tank', meaning: 'One shared, hash-chained timeline' },
      { thing: 'Cloud on top', meaning: 'Runs on Cloudflare Workers' },
    ],
  },
  'brick-fort': {
    name: 'Brick fort',
    sign: 'BENTENG',
    clues: [
      { thing: 'Nuclear bomb in the yard', meaning: 'What you guard, behind a brick wall' },
      { thing: 'Enemy tank at the wall', meaning: '20 enemy tanks per stage' },
      { thing: 'Yellow and blue tanks', meaning: 'Play alone or with a friend' },
    ],
  },
  'ai-workshop': {
    name: 'Assembly line',
    sign: 'AI WORKSHOP',
    clues: [
      { thing: 'Five stations', meaning: 'Spec, plan, implement, verify, ship' },
      { thing: 'Stop gate on the belt', meaning: 'An agent stops at the first mismatch' },
      { thing: 'Sign-off desk', meaning: 'Releases wait for tests and my own use' },
    ],
  },
  'post-office': {
    name: 'Post office',
    sign: 'RÉSUMÉ',
    clues: [
      { thing: 'Letter on the stand', meaning: 'My résumé, one PDF' },
      { thing: 'Red mailbox', meaning: 'The button on this card opens it' },
    ],
  },
  'japan-signpost': {
    name: 'Signpost',
    sign: 'JAPAN 日本',
    clues: [
      { thing: 'Arrows all over Japan', meaning: 'Open to roles anywhere in Japan' },
      { thing: 'Packed suitcase', meaning: 'Open to relocating there' },
    ],
  },
} as const satisfies Record<string, Place>;

/** Buildings made for one site each. */
export type SiteBuilding = keyof typeof PLACES;

export function isSiteBuilding(kind: string): kind is SiteBuilding {
  return Object.prototype.hasOwnProperty.call(PLACES, kind);
}
