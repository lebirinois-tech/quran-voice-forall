import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useHafsMedinaWordLines } from '@/hooks/useHafsMedinaWordLines';
import { getMushafOpeningRows } from '@/lib/mushafOpeningLayout';
import { surahs } from '@/data/surahs';
import type { HifzPageWord } from '@/lib/hifzPageWords';

interface Props<T extends HifzPageWord> {
  page: number;
  items: { w: T; i: number }[];
  renderWord: (word: T, index: number) => ReactNode;
}

export function HifzMushafPage<T extends HifzPageWord>({ page, items, renderWord }: Props<T>) {
  const lines = useHafsMedinaWordLines(page, true);
  const rows = lines ? getMushafOpeningRows(lines) : [];
  const ref = useRef<HTMLDivElement>(null);
  const fitRef = useRef<() => void>(() => undefined);
  fitRef.current = () => {
      const element = ref.current;
      if (!element || !rows.length) return;
      element.style.setProperty('--hifz-font', '32px');
      const rowHeight = element.clientHeight / rows.length;
      const minimum = Math.min(8, rowHeight / 1.75);
      let size = Math.min(32, rowHeight / 1.75);
      element.querySelectorAll<HTMLElement>('[data-hifz-line]').forEach(line => {
        const content = line.firstElementChild;
        if (content) size = Math.min(size, 32 * line.clientWidth / Math.max(content.scrollWidth, 1) * 0.96);
      });
      element.style.setProperty('--hifz-font', `${Math.max(minimum, size)}px`);
      // Fixed-size verse-number margins do not scale with the font: measure the final result too.
      for (let attempt = 0; attempt < 4; attempt++) {
        let ratio = 1;
        element.querySelectorAll<HTMLElement>('[data-hifz-line]').forEach(line => {
          if (line.firstElementChild) ratio = Math.min(ratio, (line.clientWidth - 2) / Math.max(line.firstElementChild.scrollWidth, 1));
        });
        if (ratio >= 1) break;
        size *= ratio * 0.98;
        element.style.setProperty('--hifz-font', `${Math.max(minimum, size)}px`);
      }
      // As in the reading Mushaf: short lines (pages 1–2, surah endings) stay grouped and centred
      // instead of spreading a few words across the whole width.
      element.querySelectorAll<HTMLElement>('[data-hifz-line]').forEach(line => {
        const content = line.firstElementChild as HTMLElement | null;
        if (!content) return;
        content.dataset.short = '';
        const natural = content.scrollWidth;
        content.dataset.short = page <= 2 || natural < line.clientWidth * 0.72 ? 'true' : '';
      });
  };
  // Refit after every render: revealed words and their thematic bands change the line widths
  // (they overflowed the frame on the TV once a passage was coloured).
  useLayoutEffect(() => { fitRef.current(); });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const fit = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => fitRef.current()); };
    void document.fonts.ready.then(fit);
    document.fonts.addEventListener?.('loadingdone', fit);
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); document.fonts.removeEventListener?.('loadingdone', fit); };
  }, []);

  return <article className="hifz-mushaf-page border-2 border-accent bg-card p-2" aria-label={`Page ${page}`}>
    <div ref={ref} className="hifz-mushaf-lines font-mushaf-hafs" dir="rtl">
      {rows.map((row, index) => row.kind === 'content'
        ? <div key={index} className="hifz-mushaf-line" data-hifz-line={row.line}>
          <div className="hifz-mushaf-words">{items.filter(({ w }) => w.line === row.line).map(({ w, i }) => renderWord(w, i))}</div>
        </div>
        : <div key={index} className="hifz-mushaf-line justify-center">
          {items.some(({ w }) => w.surah === row.surah) && (row.kind === 'title' ? <span className="surah-title-frame">سورة {surahs.find(s => s.number === row.surah)?.nameArabic}</span>
            : <span>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>)}
        </div>)}
    </div>
    <p className="text-center text-xs text-muted-foreground">Page {page}</p>
  </article>;
}