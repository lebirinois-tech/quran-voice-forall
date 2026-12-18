import { getRiwayaAudioRuns } from './riwayaAudioSync';

export function visualAudioReferences(riwaya: 'hafs' | 'warsh' | 'qalun', surah: number, verse: number) {
  if (riwaya === 'hafs') return [verse];
  const references = getRiwayaAudioRuns(riwaya, surah, verse).map(run => run[0]);
  return references.length ? [...new Set(references)] : [verse];
}

/** Clockwise reading path: above the page, right, below, then left. No verse is duplicated or dropped. */
export function visualVerseRegions<T>(verses: readonly T[]) {
  const size = Math.ceil(verses.length / 4);
  return {
    top: verses.slice(0, size),
    right: verses.slice(size, size * 2),
    bottom: verses.slice(size * 2, size * 3),
    left: verses.slice(size * 3),
  };
}