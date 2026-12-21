import { sanitizeTajweedHtml } from './sanitize';

/** Presentation override only: preserve every Quran character and other Tajweed colours. */
export function colorAllahName(html: string): string {
  const root = document.createElement('div');
  root.innerHTML = sanitizeTajweedHtml(html);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; start: number; end: number }[] = [];
  let text = '';
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const start = text.length;
    text += node.data;
    nodes.push({ node, start, end: text.length });
  }
  const ranges: { start: number; end: number }[] = [];
  for (const match of text.matchAll(/[\u0621-\u065F\u0670-\u06ED]+/g)) {
    const letters = [...match[0].matchAll(/[\u0621-\u064A\u0671]/g)];
    const plain = letters.map(letter => letter[0] === '\u0671' ? 'ا' : letter[0]).join('');
    const name = plain.match(/^(?:[وف]?)(?:[بك]?(الله)|(لله))$/);
    if (!name) continue;
    const length = name[1] ? 4 : 3;
    ranges.push({ start: match.index! + letters[letters.length - length].index!, end: match.index! + match[0].length });
  }
  for (const { node, start, end } of nodes) {
    const overlaps = ranges.filter(range => range.start < end && range.end > start);
    if (!overlaps.length) continue;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const range of overlaps) {
      const from = Math.max(range.start, start) - start;
      const to = Math.min(range.end, end) - start;
      fragment.append(node.data.slice(cursor, from));
      const span = document.createElement('span');
      // Keep a hex declaration: the shared sanitizer deliberately rejects rgb() styles.
      span.setAttribute('style', 'color: #DD0000;');
      span.textContent = node.data.slice(from, to);
      fragment.append(span);
      cursor = to;
    }
    fragment.append(node.data.slice(cursor));
    node.replaceWith(fragment);
  }
  return root.innerHTML;
}