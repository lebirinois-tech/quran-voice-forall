import { describe, it, expect } from 'vitest';
import { isBetterAttempt } from './hifzBest';
describe('isBetterAttempt', () => {
  it('keeps first attempt', () => expect(isBetterAttempt(undefined, 40, false)).toBe(true));
  it('replaces only a higher score', () => { expect(isBetterAttempt({ score: 80 }, 90, false)).toBe(true); expect(isBetterAttempt({ score: 80 }, 70, true)).toBe(false); });
  it('equal score adds a missing recording', () => expect(isBetterAttempt({ score: 80 }, 80, true)).toBe(true));
});
