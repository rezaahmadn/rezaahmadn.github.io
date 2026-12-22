/**
 * classic.ts — the main page: Reza's résumé as one page to read.
 *
 * Content is a web-safe version of the résumé PDF: NO phone number, NO address.
 * The projects come from data/projects.ts, which the game uses too; the ones only
 * the game shows are marked there. A section near the end is the door to the game,
 * which loads nothing here but one lazy picture.
 * The look is the game's, kept calm for reading: plates only for the header,
 * the featured projects and the things to press.
 */

import { getClassicProjects, type Project } from './data/projects';
import {
  EMAIL_URL,
  GITHUB_URL,
  HEADLINE,
  LINKEDIN_URL,
  NAME,
  RESUME_LABEL,
  RESUME_URL,
} from './data/profile';
import { icon, type IconName } from './ui/icons';
import { sprite } from './ui/pixels';

const ABOUT =
  'Software engineer with 4+ years building web and mobile products end to end: React and React Native frontends, Node.js/TypeScript backends, mostly for fintech payments. I shipped a crypto-to-fiat e-wallet at Jagad and now build internal business platforms at ADX Asia. Open to English-speaking roles anywhere in Japan, and to relocating there.';

const SKILLS: Array<[string, string]> = [
  ['Languages', 'JavaScript, TypeScript, SQL, HTML, CSS, Swift, Rust'],
  ['Frontend', 'React, React Native, Vue.js, Vite, Zustand, styled-components, Tailwind, Storybook'],
  ['Backend', 'Node.js, Express, Prisma, REST APIs, hexagonal architecture / DDD'],
  ['Databases', 'PostgreSQL, MySQL, Firebase'],
  ['Testing & Ops', 'Playwright, Vitest, Jest, Supertest, Sentry, Docker, GitHub Actions'],
  [
    'Other',
    'Git, AI coding agents (Claude Code, Codex), MCP, Solana, TON, Telegram Mini Apps & Bot API, Fastlane (iOS/Android CI/CD)',
  ],
];

// Newest first.
const EXPERIENCE: Array<{ role: string; where: string; when: string; points: string[] }> = [
  {
    role: 'Software Engineer (Contract, Remote)',
    where: 'ADX Asia',
    when: 'Aug 2026 – Present',
    points: [
      'Build internal business applications end to end, from requirements and specs to production (React, Vite, TypeScript; Node.js/Express, Prisma, PostgreSQL on a hexagonal, domain-driven backend).',
      'Built multi-step approval workflows, role-based permissions, notifications and an audit trail, plus PDF/Excel reports and dashboards.',
      'Co-built the evaluation workflow and release gate for an in-app AI assistant; wrote an AI security-review agent that reproduces each finding with a runnable test.',
      'Cut CI pipeline time by ~70% (14 min to 4 min); end-to-end and API tests with Playwright, Vitest and Supertest.',
      'Led architecture planning for the next version of the company platform.',
    ],
  },
  {
    role: 'Software Engineer',
    where: 'PT Jagadraya Jaring Terdistribusi (Jagad)',
    when: 'Dec 2022 – Aug 2026',
    points: [
      'Worked on J-Wallet across two frontend codebases — a React Native mobile app and a React/TypeScript Telegram Mini App — plus the shared Node.js/TypeScript backend.',
      'Ported ~90% of the mobile wallet into a TON-based Telegram Mini App, building the Storybook component library from scratch.',
      'Built backend features (Express, Prisma): crypto-to-fiat settlement, payment-link APIs, escrow workers, bank virtual-account top-ups — with Jest/Supertest coverage.',
      'Shipped money-movement and onboarding flows: P2P transfers with QR codes, top-ups, redemptions, payment links, referrals, bill payments, Sumsub KYC, biometric/PIN auth.',
      'Maintained the iOS/Android release pipeline with Fastlane through major React Native upgrades (0.73 → 0.81) and Solana integration.',
    ],
  },
  {
    role: 'Junior Software Engineer',
    where: 'ADX Asia',
    when: 'Jul 2022 – Dec 2022',
    points: [
      'Developed client and server features for an out-of-home advertising platform using Vue.js and Node.js.',
      'Built bulk user management with Excel import/export; fixed and documented platform reliability issues.',
    ],
  },
];

/** "How I work with AI" — provisional copy, swap freely. */
const AI_WORKFLOW =
  'I build with AI coding agents (Claude Code, Codex) every day, with guardrails: I set the requirements and constraints, an agent drafts one plan per phase that I review, a fresh agent follows one plan exactly and stops at the first mismatch, builds and tests are re-run independently, and releases are gated on tests and my own use. At ADX Asia I co-built the evaluation workflow and release gate for an in-app AI assistant, and wrote an AI security-review agent that reproduces each finding with a runnable test.';

const EDUCATION: Array<[string, string]> = [
  ['Full-Stack JavaScript Coding Bootcamp — Hacktiv8, Indonesia', '2022'],
  ['MBA, International Business Management — Khon Kaen University, Thailand', '2019 – 2021'],
  ['B.Eng, Telecommunication Engineering — Telkom University, Indonesia', '2014 – 2018'],
];

const GAME_URL = 'game.html';
const GAME_PICTURE = `${import.meta.env.BASE_URL}start/wide.webp`;
const GAME_PICTURE_ALT =
  "The game seen from above: a tank on grass beside a lake, Reza's command post and a post office with the sign Résumé.";
const GAME_TEXT =
  'These projects and a few more, as a small 3D game I built with TypeScript and three.js. Drive a tank around 1990s Jakarta and shell a building to see what is behind it.';

const SPOKEN_LANGUAGES = 'Indonesian (native) · English · Japanese (beginner, studying for JLPT N5)';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(label: string, href: string, newTab = true): HTMLAnchorElement {
  const a = el('a', undefined, label);
  a.href = href;
  if (newTab) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  return a;
}

/** A link as a plate to press. */
function plateLink(face: 'blue' | 'cream' | 'yellow', label: string, href: string, name?: IconName, newTab = true): HTMLAnchorElement {
  const a = link(label, href, newTab);
  a.className = `plate press ${face}`;
  if (name) a.prepend(icon(name, 20));
  return a;
}

function section(title: string): HTMLElement {
  const s = el('section');
  s.appendChild(el('h2', undefined, title));
  return s;
}

function projectCard(p: Project): HTMLElement {
  const card = el('article', p.featured ? 'c-project plate' : 'c-project');
  const head = el('div', 'c-project-head');
  head.appendChild(el('h4', undefined, p.title));
  if (p.url) {
    const visit = p.featured ? plateLink('blue', 'Visit', p.url) : link('Visit', p.url);
    visit.setAttribute('aria-label', `Visit ${p.title}`);
    visit.append(icon('right', 18));
    head.appendChild(visit);
  } else {
    const classified = el('span', 'c-locked');
    classified.append(icon('lock', 18), 'Classified');
    head.appendChild(classified);
  }
  card.appendChild(head);
  card.appendChild(el('p', undefined, p.blurb));
  card.appendChild(el('p', 'c-tech', `Built with ${p.tech.join(', ')}`));
  return card;
}

/** A labelled run of project cards inside the Projects section. */
function projectGroup(label: string, list: readonly Project[]): DocumentFragment {
  const group = document.createDocumentFragment();
  if (list.length === 0) return group;
  group.appendChild(el('h3', 'c-group', label));
  for (const p of list) group.appendChild(projectCard(p));
  return group;
}

const root = document.getElementById('classic');
if (!root) throw new Error('[classic] missing #classic root');

// --- Hero -------------------------------------------------------------------
const hero = el('header', 'c-hero');
const sign = el('div', 'c-sign plate green');
sign.appendChild(el('h1', undefined, NAME));
sign.appendChild(el('p', undefined, HEADLINE));
hero.appendChild(sign);
const heroLinks = el('div', 'c-links');
heroLinks.appendChild(plateLink('blue', RESUME_LABEL, RESUME_URL, 'page'));
heroLinks.appendChild(plateLink('cream', 'Email', EMAIL_URL, 'mail', false));
heroLinks.appendChild(plateLink('cream', 'LinkedIn', LINKEDIN_URL));
heroLinks.appendChild(plateLink('cream', 'GitHub', GITHUB_URL));
const gameLink = link('Play the game', GAME_URL, false);
gameLink.className = 'c-game-link';
gameLink.prepend(sprite('tank', 2));
heroLinks.appendChild(gameLink);
hero.appendChild(heroLinks);
root.appendChild(hero);

// --- About ------------------------------------------------------------------
const about = section('About');
about.appendChild(el('p', undefined, ABOUT));
root.appendChild(about);

// --- Technical Skills -------------------------------------------------------
const skills = section('Technical Skills');
const dl = el('dl', 'c-skills');
for (const [k, v] of SKILLS) {
  dl.appendChild(el('dt', undefined, k));
  dl.appendChild(el('dd', undefined, v));
}
skills.appendChild(dl);
root.appendChild(skills);

// --- Experience -------------------------------------------------------------
const exp = section('Experience');
for (const e of EXPERIENCE) {
  const item = el('article', 'c-exp');
  const head = el('div', 'c-exp-head');
  head.appendChild(el('h3', undefined, `${e.role} — ${e.where}`));
  head.appendChild(el('span', 'c-when', e.when));
  item.appendChild(head);
  const ul = el('ul');
  for (const pt of e.points) ul.appendChild(el('li', undefined, pt));
  item.appendChild(ul);
  exp.appendChild(item);
}
root.appendChild(exp);

// --- How I work with AI -----------------------------------------------------
const ai = section('How I work with AI');
ai.appendChild(el('p', undefined, AI_WORKFLOW));
root.appendChild(ai);

// --- Projects (from the shared data) ---------------------------------------
const projects = section('Projects');
const { work, personal } = getClassicProjects();
projects.appendChild(projectGroup('Work', work));
projects.appendChild(projectGroup('Personal', personal));
root.appendChild(projects);

// --- Education --------------------------------------------------------------
const edu = section('Education');
const eduList = el('ul', 'c-edu');
for (const [what, when] of EDUCATION) {
  const li = el('li');
  li.appendChild(el('span', undefined, what));
  li.appendChild(el('span', 'c-when', when));
  eduList.appendChild(li);
}
edu.appendChild(eduList);
root.appendChild(edu);

// --- Spoken languages -------------------------------------------------------
const langs = section('Spoken Languages');
langs.appendChild(el('p', undefined, SPOKEN_LANGUAGES));
root.appendChild(langs);

// --- The door to the game ---------------------------------------------------
const door = section('This portfolio is also a game');
door.className = 'c-door';
const picture = el('img');
picture.loading = 'lazy'; // before src, or it loads at once
picture.width = 1950;
picture.height = 1235;
picture.alt = GAME_PICTURE_ALT;
picture.src = GAME_PICTURE;
const play = plateLink('yellow', 'Play the game', GAME_URL, undefined, false);
play.prepend(sprite('tank', 3));
play.append(icon('right'));
door.append(picture, el('p', undefined, GAME_TEXT), play);
root.appendChild(door);

// --- Footer -----------------------------------------------------------------
const foot = el('footer', 'c-foot');
const footLine = el('p');
footLine.append('Open a channel: ');
footLine.appendChild(link('Email', EMAIL_URL, false));
footLine.append(' · ');
footLine.appendChild(link('LinkedIn', LINKEDIN_URL));
footLine.append(' · ');
footLine.appendChild(link('GitHub', GITHUB_URL));
footLine.append(' · ');
footLine.appendChild(link(RESUME_LABEL, RESUME_URL));
foot.appendChild(footLine);
root.appendChild(foot);
