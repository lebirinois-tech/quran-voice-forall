import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { hifzPageWords, hifzRangesForPages } from './hifzPageWords';
import type { PackedPages } from '@/hooks/useHafsMedinaWordLines';

const pages = JSON.parse(readFileSync('public/data/hafs-medina-word-lines.json', 'utf8')) as PackedPages;
it('page 2 contains 36 Quran words (not isolated pause marks) and five endings of Baqarah 1–5', () => {
  const words = hifzPageWords(pages, [{ surah: 2, from: 1, to: 5 }], [2, 2]);
  expect(words).toHaveLength(36);
  expect(words.filter(w => w.endOfVerse).map(w => w.verse)).toEqual([1, 2, 3, 4, 5]);
});
it('resolves page 2 as Baqarah 1–5 from official rows', () => {
  expect(hifzRangesForPages(pages, 2, 2)).toEqual([{ surah: 2, from: 1, to: 5 }]);
});
it('a detected Ash-Sharh passage on page 596 does not test Al-Layl or Ad-Duha', () => {
  const words = hifzPageWords(pages, [{ surah: 94, from: 1, to: 8 }]);
  expect([...new Set(words.map(w => w.surah))]).toEqual([94]);
  expect([...new Set(words.map(w => w.page))]).toEqual([596]);
});
it('a page selection keeps the official first and last word even for split verses', () => {
  const words = hifzPageWords(pages, [{ surah: 2, from: 1, to: 286 }], [42, 42]);
  const official = Object.values(pages['42']).flat().filter(w => w[2] === 'word');
  expect(words.map(w => w.text)).toEqual(official.map(w => w[3]));
});