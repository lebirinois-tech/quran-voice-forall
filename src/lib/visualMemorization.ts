import { getRiwayaAudioRuns } from './riwayaAudioSync';

export function visualAudioReferences(riwaya: 'hafs' | 'warsh' | 'qalun', surah: number, verse: number) {
  if (riwaya === 'hafs') return [verse];
  const references = getRiwayaAudioRuns(riwaya, surah, verse).map(run => run[0]);
  return references.length ? [...new Set(references)] : [verse];
}

/**
 * Reading path around the page: above, right, left, then below. No verse is duplicated or dropped.
 * Cuts prefer the borders between colour groups, so one theme stays on one side where the balance allows it.
 */
export function visualVerseRegions<T>(verses: readonly T[], groupOf?: (verse: T) => unknown) {
  const count = verses.length;
  const ideal = count / 4;
  const splitsGroup = (cut: number) => !!groupOf && cut > 0 && cut < count && groupOf(verses[cut - 1]) === groupOf(verses[cut]);
  let best = [0, 0, 0];
  let bestCost = Infinity;
  for (let a = 0; a <= count && ideal > 0; a += 1) {
    for (let b = a; b <= count; b += 1) {
      for (let c = b; c <= count; c += 1) {
        const sizes = [a, b - a, c - b, count - c];
        const balance = sizes.reduce((sum, size) => sum + ((size - ideal) / ideal) ** 2, 0);
        // The page stays centred when the right and left columns carry the same number of verses.
        const sides = ((sizes[1] - sizes[2]) / ideal) ** 2;
        const splits = [a, b, c].filter(splitsGroup).length;
        const cost = balance + sides + splits * 1.5;
        if (cost < bestCost - 1e-9) { bestCost = cost; best = [a, b, c]; }
      }
    }
  }
  const [a, b, c] = best;
  return { top: verses.slice(0, a), right: verses.slice(a, b), left: verses.slice(b, c), bottom: verses.slice(c) };
}
