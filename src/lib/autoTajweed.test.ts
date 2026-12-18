import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyAutoTajweed } from './autoTajweed';
import { sanitizeTajweedHtml } from './sanitize';

const render = (text: string) => {
  const root = document.createElement('div');
  root.innerHTML = sanitizeTajweedHtml(applyAutoTajweed(text));
  expect(root.textContent).toBe(text);
  return root;
};

describe('Ghunnah keeps its green color regardless of mark order', () => {
  it.each(['نَّ', 'نَّ', 'نِّ', 'نِّ', 'نُّ', 'نُّ', 'مَّ', 'مَّ'])('colors the entire carrying cluster %s', (cluster) => {
    const root = render(cluster);
    expect(root.querySelector('span')?.textContent).toBe(cluster);
    expect(root.querySelector('span')?.style.color).toBe('rgb(42, 173, 42)');
  });

  it('does not color unshaddaded noon or borrow a letter across whitespace', () => {
    for (const text of ['نَ', 'نِ', 'نُ', 'نَ ّ', 'لَّ']) {
      expect(render(text).querySelector('[style*="#2AAD2A"]')).toBeNull();
    }
  });

  it.each(['quran-hafs-fr', 'warsh-data', 'qalun-data'])('colors every distinct shaddaded noon cluster in the bundled %s corpus', (file) => {
    const data = JSON.parse(readFileSync(`public/data/${file}.json`, 'utf8'));
    const texts: string[] = Array.isArray(data)
      ? data.map((verse) => verse.aya_text)
      : Object.values(data).flatMap((surah: { arabic: { text: string }[] }) => surah.arabic.map((verse) => verse.text));
    const clusters = new Set(texts.flatMap((text) => text.match(/ن[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]*\u0651[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]*/g) ?? []));
    expect(clusters.size).toBeGreaterThan(0);
    for (const cluster of clusters) {
      const root = render(cluster);
      expect(root.querySelector('span')?.textContent, `${file}: ${cluster}`).toBe(cluster);
      expect(root.querySelector('span')?.style.color, `${file}: ${cluster}`).toBe('rgb(42, 173, 42)');
    }
  });
});

// Référence : Mushaf Tajweed imprimé (pages 2 et 3) fourni par l'utilisateur.
describe('Only the ghunnah letter is colored, never the letter after it', () => {
  const GREEN = 'rgb(42, 173, 42)';
  const GRAY = 'rgb(170, 170, 170)';
  const colored = (text: string, context?: { before?: string; after?: string }) => {
    const root = document.createElement('div');
    root.innerHTML = sanitizeTajweedHtml(applyAutoTajweed(text, context));
    expect(root.textContent).toBe(text);
    return Array.from(root.querySelectorAll('span')).map((span) => [span.textContent, span.style.color]);
  };

  it.each(['يُنفِقُونَ', 'أُنزِلَ', 'أَنفُسَهُمْ'])('ikhfa inside %s colors the bare noon only', (word) => {
    expect(colored(word).filter(([, color]) => color === GREEN)).toEqual([['ن', GREEN]]);
  });

  it('ikhfa between two words colors the noon and leaves the next word black', () => {
    expect(colored('مِن قَبْلِكَ').filter(([, color]) => color === GREEN)).toEqual([['ن', GREEN]]);
    expect(colored('مِن', { after: 'قَبْلِكَ' })).toEqual([['ن', GREEN]]);
    expect(colored('قَبْلِكَ', { before: 'مِن' }).some(([, color]) => color === GREEN)).toBe(false);
  });

  it('idgham without ghunnah grays the noon and leaves the next letter alone', () => {
    expect(colored('مِن', { after: 'رَّبِّهِمْ' })).toEqual([['ن', GRAY]]);
    expect(colored('رَّبِّهِمْ', { before: 'مِن' }).some(([, color]) => color === GRAY || color === GREEN)).toBe(false);
  });

  it('idgham with ghunnah grays the noon; the ghunnah is on the following ya', () => {
    expect(colored('مَن', { after: 'يَقُولُ' })).toEqual([['ن', GRAY]]);
    expect(colored('يَقُولُ', { before: 'مَن' })[0]).toEqual(['يَ', GREEN]);
  });

  it('meem sakin before ba colors the meem only', () => {
    expect(colored('هُم', { after: 'بِمُؤْمِنِينَ' })).toEqual([['م', GREEN]]);
    expect(colored('بِمُؤْمِنِينَ', { before: 'هُم' }).some(([, color]) => color === GREEN)).toBe(false);
  });

  it('tanween ikhfa colors the tanween letter and not the next word', () => {
    expect(colored('عَذَابٌ', { after: 'شَدِيدٌ' }).filter(([, color]) => color === GREEN)).toEqual([['بٌ', GREEN]]);
    expect(colored('شَدِيدٌ', { before: 'عَذَابٌ' }).some(([, color]) => color === GREEN)).toBe(false);
  });

  it('keeps izhar inside a word uncolored', () => {
    expect(colored('ٱلدُّنْيَا').some(([, color]) => color === GREEN)).toBe(false);
  });
});
