import { searchTokens, type SearchVerse } from './quranSearch';
import type { HifzCorpus } from './hifzPlan';

/**
 * Spoken (dictation) spelling differs from Uthmani spelling and word splits (يا قوم / ياقوم).
 * Both sides become a letter skeleton without alifs, hamzas or spaces; the displayed corpus is never changed.
 */
export const recitationTokens = (text: string): string[] => searchTokens(
  text.replace(/و\u0670/g, '').replace(/\u0670/g, ''),
).map(word => word.replace(/[^\u0621-\u064a]/g, '').replace(/[اءى]/g, m => (m === 'ى' ? 'ي' : '')))
  .filter(Boolean);

export interface RecitationIndex { letters: string; locations: SearchVerse[] }
const SEPARATOR: SearchVerse = { surah: 0, verse: 0, page: 0, juz: 0, text: '' };
export function buildRecitationIndex(corpus: HifzCorpus): RecitationIndex {
  let letters = '';
  const locations: SearchVerse[] = [];
  for (const [surah, value] of Object.entries(corpus).sort(([a], [b]) => Number(a) - Number(b))) {
    for (const verse of value.arabic) {
      const location = { surah: Number(surah), verse: verse.numberInSurah, page: verse.page, juz: verse.juz, text: verse.text };
      for (const word of recitationTokens(verse.text)) { letters += word; for (let i = 0; i < word.length; i++) locations.push(location); }
    }
    // Never match a phrase across two unrelated surahs.
    letters += '|'; locations.push(SEPARATOR);
  }
  return { letters, locations };
}

/** Require four consecutive spoken words; repeated passages remain explicit choices, never a guessed first result. */
export function detectRecitation(index: RecitationIndex, transcript: string): SearchVerse[] {
  const heard = recitationTokens(transcript).slice(-16);
  for (let length = heard.length; length >= 4; length--) {
    const query = heard.slice(-length).join('');
    if (query.length < 10) break;
    const matches = new Map<string, SearchVerse>();
    for (let i = index.letters.indexOf(query); i !== -1; i = index.letters.indexOf(query, i + 1)) {
      const location = index.locations[i];
      matches.set(`${location.surah}:${location.verse}`, location);
    }
    if (matches.size) return [...matches.values()];
  }
  return [];
}
