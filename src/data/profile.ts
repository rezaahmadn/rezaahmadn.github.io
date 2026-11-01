/**
 * profile.ts — the single source for who this portfolio belongs to: name,
 * headline and contact links. Used by the classic page, the loading screen,
 * Commander Reza's radio/intro copy and the project data.
 *
 * Keep it pure data (no imports), like projects.ts, so editing a link can never
 * break game code. Every export must stay a non-empty string (tests check it).
 */

export const NAME = 'Reza Ahmad Nurfauzan';
/** Short name for in-game copy ("Commander Reza"). */
export const FIRST_NAME = 'Reza';
export const ROLE = 'Software Engineer';
export const STACK = 'React · React Native · TypeScript · Node.js';
export const HEADLINE = `${ROLE} — ${STACK}`;

export const EMAIL = 'rezaahmadn@gmail.com';
export const EMAIL_URL = `mailto:${EMAIL}`;
export const LINKEDIN_URL = 'https://www.linkedin.com/in/rezaahmadn/';
export const GITHUB_URL = 'https://github.com/rezaahmadn';
/** Served from public/ — the owner drops the PDF in (no phone number in it). */
export const RESUME_URL = '/resume-reza-ahmad-nurfauzan.pdf';
export const RESUME_LABEL = 'Resume (PDF)';
