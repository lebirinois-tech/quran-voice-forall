import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRecitationIndex, detectRecitation } from './recitationDetection';
import type { HifzCorpus } from './hifzPlan';

const corpus = JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8')) as HifzCorpus;
const index = buildRecitationIndex(corpus);
describe('Automatic recitation page detection', () => {
  it('locates Ayat al-Kursi on page 42 without a manually selected surah', () => {
    expect(detectRecitation(index, 'الله لا إله إلا هو الحي القيوم')).toMatchObject([{ surah: 2, verse: 255, page: 42 }]);
  });
  it('locates the opening of Al-Baqarah on page 2', () => {
    expect(detectRecitation(index, 'ذلك الكتاب لا ريب فيه هدى للمتقين')).toMatchObject([{ surah: 2, verse: 2, page: 2 }]);
  });
  it('does not guess a location from only three words', () => {
    expect(detectRecitation(index, 'الله لا إله')).toEqual([]);
  });
  it('keeps all occurrences of a repeated passage for explicit selection', () => {
    expect(detectRecitation(index, 'فبأي آلاء ربكما تكذبان').length).toBeGreaterThan(1);
  });
  it('matches consecutive words across a verse boundary', () => {
    expect(detectRecitation(index, 'رب العالمين الرحمن الرحيم مالك يوم الدين')).toMatchObject([{ surah: 1, verse: 2, page: 1 }]);
  });
});