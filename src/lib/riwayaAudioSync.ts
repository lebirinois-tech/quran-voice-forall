import correspondence from '@/data/riwaya-audio-map.json';
import { applyAutoTajweed } from './autoTajweed';
import { sanitizeTajweedHtml } from './sanitize';

export type IndexedRiwaya = 'warsh' | 'qalun';
type Run = [number, number, number, number];
const index = correspondence as unknown as Record<IndexedRiwaya, Record<string, Record<string, Run[]>>>;

export function getRiwayaAudioRuns(riwaya: IndexedRiwaya, surah: number, verse: number): Run[] {
  return index[riwaya][String(surah)]?.[String(verse)] ?? [];
}

/** The dataset ends each verse with its number in Eastern digits; the app draws its own 1, 2, 3 marker instead. */
export const stripVerseEndNumber = (text: string) => text.replace(/[\s\u00a0]*[\u0660-\u0669\u06f0-\u06f9]+\s*$/, '');

/** Split at metadata offsets only: all spelling, marks and whitespace stay intact. */
export function riwayaAudioHtml(source: string, riwaya: IndexedRiwaya, surah: number, verse: number): string {
  const text = stripVerseEndNumber(source);
  return getRiwayaAudioRuns(riwaya, surah, verse).map(([audioVerse, start, end]) =>
    `<span data-audio-verse="${audioVerse}">${sanitizeTajweedHtml(applyAutoTajweed(text.slice(start, end), { before: text.slice(0, start).trim() || undefined, after: text.slice(end).trim() || undefined }))}</span>`
  ).join('') || sanitizeTajweedHtml(applyAutoTajweed(text));
}

/** Verse view and playback share the recording's references, not Medinan ordinals. */
export function riwayaTextByAudioVerse(texts: Record<number, string>, riwaya: IndexedRiwaya, surah: number): Record<number, string> {
  const result: Record<number, string> = {};
  for (const [nativeVerse, text] of Object.entries(texts)) {
    for (const [audioVerse, start, end] of getRiwayaAudioRuns(riwaya, surah, Number(nativeVerse))) {
      const fragment = text.slice(start, end).replace(/[\u0660-\u0669\u06f0-\u06f9]+/g, '').trim();
      result[audioVerse] = result[audioVerse] ? `${result[audioVerse]} ${fragment}` : fragment;
    }
  }
  if (surah === 1 && Object.keys(texts).length) result[1] = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
  return result;
}

export function riwayaAudioPage(riwaya: IndexedRiwaya, surah: number, audioVerse: number): number | undefined {
  for (const runs of Object.values(index[riwaya][String(surah)] ?? {})) {
    const run = runs.find(([verse]) => verse === audioVerse);
    if (run) return run[3];
  }
  return surah === 1 && audioVerse === 1 ? 1 : undefined;
}