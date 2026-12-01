import { searchTokens, type SearchVerse } from './quranSearch';
import type { HifzCorpus } from './hifzPlan';

/** Spoken spelling differs from Uthmani spelling; never change the displayed corpus. */
export const recitationTokens = (text: string): string[] => searchTokens(text.replace(/\u0670/g, 'ا'))
  .map(word => word.replace(/[^\u0621-\u064a]/g, '').replace(/ء/g, '')
    .replace(/الرحمن/g, 'الرحمان').replace(/^ذلك$/, 'ذالك')
    .replace(/اوليك/g, 'اولايك'))
  .filter(Boolean);

export interface RecitationIndex { words: string[]; locations: SearchVerse[] }
export function buildRecitationIndex(corpus: HifzCorpus): RecitationIndex {
  const words: string[] = [];
  const locations: SearchVerse[] = [];
  for (const [surah, value] of Object.entries(corpus).sort(([a], [b]) => Number(a) - Number(b))) {
    for (const verse of value.arabic) {
      const location = { surah: Number(surah), verse: verse.numberInSurah, page: verse.page, juz: verse.juz, text: verse.text };
      for (const word of recitationTokens(verse.text)) { words.push(word); locations.push(location); }
    }
    // Never match a phrase across two unrelated surahs.
    words.push('|'); locations.push({ surah: 0, verse: 0, page: 0, juz: 0, text: '' });
  }
  return { words, locations };
}

/** Require four consecutive words; repeated passages remain explicit choices, never a guessed first result. */
export function detectRecitation(index: RecitationIndex, transcript: string): SearchVerse[] {
  const heard = recitationTokens(transcript).slice(-16);
  for (let length = heard.length; length >= 4; length--) {
    const query = heard.slice(-length);
    const matches = new Map<string, SearchVerse>();
    for (let i = 0; i <= index.words.length - length; i++) {
      if (!query.every((word, j) => index.words[i + j] === word)) continue;
      const location = index.locations[i];
      matches.set(`${location.surah}:${location.verse}`, location);
    }
    if (matches.size) return [...matches.values()];
  }
  return [];
}