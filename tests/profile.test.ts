import { describe, it, expect } from 'vitest';
import * as profile from '../src/data/profile';

describe('profile constants (single source for name/links)', () => {
  it('exports only non-empty strings', () => {
    const entries = Object.entries(profile);
    expect(entries.length).toBeGreaterThan(0);
    for (const [key, value] of entries) {
      expect(typeof value, key).toBe('string');
      expect((value as string).trim().length, key).toBeGreaterThan(0);
    }
  });

  it('has absolute https LinkedIn and GitHub URLs', () => {
    for (const url of [profile.LINKEDIN_URL, profile.GITHUB_URL]) {
      expect(new URL(url).protocol).toBe('https:');
    }
  });

  it('builds the mailto link from the email address', () => {
    expect(profile.EMAIL).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
    expect(profile.EMAIL_URL).toBe(`mailto:${profile.EMAIL}`);
  });

  it('points the resume at a root-relative PDF', () => {
    expect(profile.RESUME_URL).toBe('/resume-reza-ahmad-nurfauzan.pdf');
  });
});
