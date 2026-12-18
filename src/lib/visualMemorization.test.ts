import { describe, expect, it } from 'vitest';
import { visualVerseRegions, visualAudioReferences } from './visualMemorization';

describe('visual memorization reading path', () => {
  it.each(['warsh', 'qalun'] as const)('plays Al-hamdu after Basmala in %s', riwaya => {
    expect(visualAudioReferences(riwaya, 1, 1)).toEqual([2]);
  });
  it('keeps Hafs verse references unchanged', () => {
    expect(visualAudioReferences('hafs', 1, 1)).toEqual([1]);
  });
  it.each([0, 1, 7, 16, 30])('keeps each of %i verses exactly once in reading order', count => {
    const verses = Array.from({ length: count }, (_, i) => ({ surah: i < 3 ? 86 : 87, verse: i + 1 }));
    const regions = visualVerseRegions(verses);
    expect([...regions.top, ...regions.right, ...regions.bottom, ...regions.left]).toEqual(verses);
  });
  it('keeps separate identities for two surahs sharing a page', () => {
    const verses = [{ surah: 113, verse: 1 }, { surah: 114, verse: 1 }];
    const regions = visualVerseRegions(verses);
    expect(regions.top).toEqual([verses[0]]);
    expect(regions.right).toEqual([verses[1]]);
  });
});