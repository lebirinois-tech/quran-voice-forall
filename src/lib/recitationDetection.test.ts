import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRecitationIndex, detectRecitation } from './recitationDetection';
import type { HifzCorpus } from './hifzPlan';

const corpus = JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8')) as HifzCorpus;
const index = buildRecitationIndex(corpus);
describe('Automatic recitation page detection', () => {
  it('does not guess between the identical openings on pages 42 and 50', () => {
    expect(detectRecitation(index, 'الله لا إله إلا هو الحي القيوم')).toMatchObject([{ surah: 2, verse: 255, page: 42 }, { surah: 3, verse: 2, page: 50 }]);
  });
  it('locates Ayat al-Kursi uniquely after its next words', () => {
    expect(detectRecitation(index, 'الله لا إله إلا هو الحي القيوم لا تأخذه سنة')).toMatchObject([{ surah: 2, verse: 255, page: 42 }]);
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
  it('locates Ash-Sharh itself, not the preceding surahs of page 596', () => {
    expect(detectRecitation(index, 'ألم نشرح لك صدرك')).toMatchObject([{ surah: 94, verse: 1, page: 596 }]);
  });
});
describe('Dictation spelling versus Uthmani spelling', () => {
  it.each([
    ['تبارك الذي بيده الملك وهو على كل شيء قدير', 67, 1],
    ['والضحى والليل اذا سجى ما ودعك ربك وما قلى', 93, 1],
    ['الذين يؤمنون بالغيب ويقيمون الصلاة ومما رزقناهم ينفقون', 2, 3],
    ['وإذ قال موسى لقومه يا قوم إنكم ظلمتم أنفسكم', 2, 54],
    ['والسماء ذات البروج واليوم الموعود', 85, 1],
  ])('locates %s', (text, surah, verse) => {
    const found = detectRecitation(index, text);
    expect(found).toHaveLength(1);
    expect(found[0].surah).toBe(surah);
    expect(found[0].verse).toBeLessThanOrEqual(verse + 1);
  });
});
