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
    const regions = visualVerseRegions(verses, verse => verse.surah);
    expect([...regions.top, ...regions.right, ...regions.left, ...regions.bottom]).toEqual(verses);
  });
  const numbers = (items: { verse: number }[]) => items.map(item => item.verse);
  it('lays out page 3 as requested: 6-7 above, 8-10 right, 11-13 left, 14-16 below', () => {
    const verses = Array.from({ length: 11 }, (_, i) => ({ verse: i + 6, theme: i < 2 ? 'violet' : 'sable' }));
    const regions = visualVerseRegions(verses, verse => verse.theme);
    expect(numbers(regions.top)).toEqual([6, 7]);
    expect(numbers(regions.right)).toEqual([8, 9, 10]);
    expect(numbers(regions.left)).toEqual([11, 12, 13]);
    expect(numbers(regions.bottom)).toEqual([14, 15, 16]);
  });
  it('keeps each colour of page 5 on one side and the page between two columns', () => {
    const themes = ['bleu', 'jaune', 'jaune', 'rose', 'rose'];
    const verses = themes.map((theme, i) => ({ verse: i + 25, theme }));
    const regions = visualVerseRegions(verses, verse => verse.theme);
    expect(numbers(regions.top)).toEqual([25]);
    expect(numbers(regions.right)).toEqual([26, 27]);
    expect(numbers(regions.left)).toEqual([28, 29]);
    expect(numbers(regions.bottom)).toEqual([]);
  });
  it('moves verses of a crowded page from the narrow sides to the rows above and below', () => {
    const verses = Array.from({ length: 40 }, (_, i) => ({ verse: i + 1 }));
    const regular = visualVerseRegions(verses);
    const crowded = visualVerseRegions(verses, undefined, 0.1);
    expect(numbers(regular.right)).toHaveLength(10);
    expect(numbers(crowded.right)).toHaveLength(4);
    expect(numbers(crowded.left)).toHaveLength(4);
    expect([...crowded.top, ...crowded.right, ...crowded.left, ...crowded.bottom]).toEqual(verses);
  });
  it('keeps separate identities for two surahs sharing a page', () => {
    const verses = [{ surah: 113, verse: 1 }, { surah: 114, verse: 1 }];
    const regions = visualVerseRegions(verses, verse => verse.surah);
    expect(regions.right).toEqual([verses[0]]);
    expect(regions.left).toEqual([verses[1]]);
  });
});
