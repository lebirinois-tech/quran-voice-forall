import { describe, expect, it } from 'vitest';
import { colorAllahName } from './allahNameColor';
import { applyAutoTajweed } from './autoTajweed';
import { sanitizeTajweedHtml } from './sanitize';

describe('Allah name presentation in memorization', () => {
  it.each(['ٱللَّهِ', 'اللّٰهِ', 'اللَّهُ', 'الله', 'وَٱللَّهُ', 'بِاللَّهِ', 'لِلَّهِ', 'وَلِلَّهِ'])('shows %s in red without altering text', text => {
    const root = document.createElement('div');
    root.innerHTML = sanitizeTajweedHtml(colorAllahName(applyAutoTajweed(text)));
    expect(root.textContent).toBe(text);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let red = '';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if ((node.parentElement as HTMLElement).style.color === 'rgb(221, 0, 0)') red += node.textContent;
    }
    expect(red.replace(/[\u064B-\u065F\u0670]/g, '').replace(/ٱ/g, 'ا')).toBe(text.includes('لِلَّه') ? 'لله' : 'الله');
  });
  it('leaves other words and their Tajweed unchanged', () => {
    const html = applyAutoTajweed('إِنَّ رَحْمَةَ ٱللَّهِ');
    const root = document.createElement('div');
    root.innerHTML = colorAllahName(html);
    expect(root.textContent).toBe('إِنَّ رَحْمَةَ ٱللَّهِ');
    expect(Array.from(root.querySelectorAll('span')).find(span => span.style.color === 'rgb(42, 173, 42)')?.textContent).toBe('نَّ');
    expect(colorAllahName('اللهم إله')).toBe('اللهم إله');
  });
});