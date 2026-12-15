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