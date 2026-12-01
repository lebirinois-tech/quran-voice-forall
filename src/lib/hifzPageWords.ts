import type { PackedPages } from '@/hooks/useHafsMedinaWordLines';
import type { HifzRange } from './hifzPlan';

export interface HifzPageWord {
  surah: number; verse: number; page: number; line: number; text: string; endOfVerse: boolean;
}

export function hifzRangesForPages(pages: PackedPages, start: number, end: number): HifzRange[] {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > 604 || end < start) return [];
  const ranges = new Map<number, HifzRange>();
  for (let page = start; page <= end; page++) {
    for (const [surah, verse, kind] of Object.values(pages[String(page)] ?? {}).flat()) {
      if (kind !== 'word') continue;
      const range = ranges.get(surah);
      if (range) { range.from = Math.min(range.from, verse); range.to = Math.max(range.to, verse); }
      else ranges.set(surah, { surah, from: verse, to: verse });
    }
  }
  return [...ranges.values()];
}

/** Use the official word rows, not whitespace splitting (which counts isolated pause marks). */
export function hifzPageWords(pages: PackedPages, ranges: HifzRange[], pageRange?: [number, number]): HifzPageWord[] {
  const words: HifzPageWord[] = [];
  const last = new Map<string, number>();
  for (const page of Object.keys(pages).map(Number).sort((a, b) => a - b)) {
    if (pageRange && (page < pageRange[0] || page > pageRange[1])) continue;
    for (let line = 1; line <= 15; line++) {
      for (const [surah, verse, kind, text] of pages[String(page)][String(line)] ?? []) {
        if (!ranges.some(r => r.surah === surah && verse >= r.from && verse <= r.to)) continue;
        const key = `${surah}:${verse}`;
        if (kind === 'end') {
          const i = last.get(key);
          if (i !== undefined) words[i].endOfVerse = true;
        } else {
          last.set(key, words.length);
          words.push({ surah, verse, page, line, text, endOfVerse: false });
        }
      }
    }
  }
  return words;
}