import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { getRiwayaAudioRuns, riwayaAudioHtml, riwayaAudioPage, riwayaTextByAudioVerse, stripVerseEndNumber } from './riwayaAudioSync';

interface NativeVerse { sura_no: number; aya_no: number; aya_text: string }
for (const riwaya of ['warsh', 'qalun'] as const) {
  const corpus: NativeVerse[] = JSON.parse(readFileSync(`public/data/${riwaya}-data.json`, 'utf8'));
  const texts = (surah: number) => Object.fromEntries(corpus.filter(v => v.sura_no === surah).map(v => [v.aya_no, v.aya_text]));
  describe(`${riwaya} audio correspondence`, () => {
    it('maps audio Fatiha 2 to الحمد rather than the native verse 2 الرحمن', () => {
      expect(getRiwayaAudioRuns(riwaya, 1, 1).map(r => r[0])).toEqual([2]);
      expect(riwayaTextByAudioVerse(texts(1), riwaya, 1)[2]).toContain('حَمْد');
    });
    it('highlights both native portions of the final Fatiha recording', () => {
      expect(getRiwayaAudioRuns(riwaya, 1, 6).map(r => r[0])).toEqual([7]);
      expect(getRiwayaAudioRuns(riwaya, 1, 7).map(r => r[0])).toEqual([7]);
    });
    it('splits the first Baqarah printed verse between audio files 1 and 2', () => {
      expect(getRiwayaAudioRuns(riwaya, 2, 1).map(r => r[0])).toEqual([1, 2]);
      const mapped = riwayaTextByAudioVerse(texts(2), riwaya, 2);
      expect(mapped[1]).not.toContain('ذَٰلِكَ');
      expect(mapped[2]).toContain('ذَٰلِكَ');
      expect(mapped[3]).toContain(riwaya === 'warsh' ? 'يُومِنُونَ' : 'يُؤْمِنُونَ');
      expect(mapped[286]).toContain('يُكَلِّفُ');
    });
    it('preserves every source character and covers all audio verse references offline', () => {
      const hafs = JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8'));
      for (const v of corpus) {
        const runs = getRiwayaAudioRuns(riwaya, v.sura_no, v.aya_no);
        expect(runs.map(([, start, end]) => v.aya_text.slice(start, end)).join('')).toBe(v.aya_text);
        expect(runs.every(([, start, end, page]) => end > start && page >= 1 && page <= 604)).toBe(true);
      }
      for (let s = 1; s <= 114; s++) {
        const mapped = riwayaTextByAudioVerse(texts(s), riwaya, s);
        expect(Object.keys(mapped).map(Number).sort((a,b) => a-b)).toEqual(Array.from({ length: hafs[String(s)].arabic.length }, (_, i) => i+1));
      }
    });
    it('resolves page changes from the printed passage, not the ordinal audio number', () => {
      expect(riwayaAudioPage(riwaya, 1, 1)).toBe(1);
      expect(riwayaAudioPage(riwaya, 2, 1)).toBe(2);
      expect(riwayaAudioPage(riwaya, 114, 6)).toBe(604);
    });
  });
}
describe('verse end numbers', () => {
  it('removes the Eastern-digit verse number so only the 1, 2, 3 marker remains', () => {
    expect(stripVerseEndNumber('هُمُ اُ۬لْمُفْلِحُونَۖ\u00a0٤')).toBe('هُمُ اُ۬لْمُفْلِحُونَۖ');
    expect(riwayaAudioHtml('هُمُ اُ۬لْمُفْلِحُونَۖ\u00a0٢٨٥', 'warsh', 2, 4)).not.toMatch(/[\u0660-\u0669]/);
  });
  it('keeps the Quran text itself unchanged', () => {
    expect(stripVerseEndNumber('وَبِالَاخِرَةِ هُمْ يُوقِنُونَ')).toBe('وَبِالَاخِرَةِ هُمْ يُوقِنُونَ');
  });
});
