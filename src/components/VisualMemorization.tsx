import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { visualVerseRegions } from '@/lib/visualMemorization';
import { sanitizeTajweedHtml } from '@/lib/sanitize';
import { colorAllahName } from '@/lib/allahNameColor';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { QuranTheme } from '@/data/quranThemes';
import { Play } from 'lucide-react';

export interface VisualVerse { surah: number; verse: number; audioVerses: number[]; html: string; theme: QuranTheme | null }
interface Props {
  enabled: boolean;
  riwaya?: 'hafs' | 'warsh' | 'qalun';
  verses: VisualVerse[];
  currentSurah: number;
  currentVerse?: number;
  playing?: boolean;
  onPlay: (surah: number, verse: number, endVerse?: number) => void;
  onTafsir: (surah: number, verse: number) => void;
  children: ReactNode;
}

export function VisualMemorization({ enabled, riwaya = 'hafs', verses, currentSurah, currentVerse, playing, onPlay, onTafsir, children }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [fontStep, setFontStep] = useState(0);
  const fontScale = 1 + fontStep * 0.15;
  useEffect(() => {
    if (enabled && playing) ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [enabled, playing, currentSurah, currentVerse]);
  const layoutKey = verses.map(item => `${item.surah}:${item.verse}:${item.html.length}`).join('|');
  // Phones: a crowded page moves verses from the narrow side columns to the rows above and below.
  const [narrow, setNarrow] = useState({ key: '', share: 0.25 });
  const sideShare = narrow.key === layoutKey ? narrow.share : 0.25;
  // Wide screens: one text size for every card, reduced until each verse is fully visible, and a
  // book-shaped central page whose width follows its height so its lines are neither stretched nor scattered.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!enabled || !root || typeof ResizeObserver === 'undefined') return;
    const pageCell = root.querySelector<HTMLElement>('.visual-memorization-page');
    let frame = 0;
    const fit = () => {
      const width = root.clientWidth;
      if (!width || !root.clientHeight || !pageCell) return;
      // Fit the original layout first; never cancel the learner's enlargement by shrinking it again.
      root.style.setProperty('--visual-text-scale', '1');
      const phone = width <= 600;
      const largest = phone ? 13 : Math.round(Math.min(23, Math.max(13, Math.min(width * 0.017, root.clientHeight * 0.03))));
      // Phones shrink the text of crowded pages so that every verse stays in view.
      const smallest = phone ? 9 : 11;
      const overflows = () => Array.from(root.querySelectorAll<HTMLElement>('.visual-verses, .visual-verse-text'))
        .some(el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
      // Pages with many verses: the side columns pass to two cards per row before the text gets smaller.
      const fits = (size: number, dense: boolean) => {
        root.toggleAttribute('data-dense', dense);
        root.style.setProperty('--visual-verse-font', `${size}px`);
        const pageWidth = Math.min(pageCell.clientHeight * 0.7, width * (phone ? 0.545 : 0.46));
        root.style.setProperty('--visual-page-width', `${Math.round(pageWidth)}px`);
        // The central page keeps more than half of the height while the cards stay readable.
        const pageTooShort = phone ? size > 10 && pageCell.clientHeight < root.clientHeight * 0.45 : size > 12 && pageCell.clientHeight < root.clientHeight * 0.56;
        return !overflows() && !pageTooShort;
      };
      for (let size = largest; ; size -= 1) {
        if (fits(size, false) || (!phone && fits(size, true))) break;
        if (size <= smallest) {
          if (phone && sideShare > 0.101) setNarrow({ key: layoutKey, share: sideShare - 0.05 });
          break;
        }
      }
      root.style.setProperty('--visual-text-scale', String(fontScale));
    };
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    observer.observe(root);
    fit();
    // Quran fonts arrive in several files; each late arrival changes the height of the cards.
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    fonts?.ready?.then(fit);
    fonts?.addEventListener?.('loadingdone', fit);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); fonts?.removeEventListener?.('loadingdone', fit); };
  }, [enabled, layoutKey, riwaya, sideShare, fontScale]);
  if (!enabled) return <>{children}</>;
  const regions = visualVerseRegions(verses, item => `${item.surah}:${item.theme?.id ?? ''}`, sideShare);
  return <div className="flex h-full min-h-0 w-full flex-col">
    <div className="flex shrink-0 items-center justify-center gap-2 py-1" role="group" aria-label={t('fontSize')}
      onTouchStart={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}>
      <button type="button" aria-label="A-" title={t('fontSize')} disabled={fontStep <= -2}
        onClick={() => setFontStep(step => Math.max(-2, step - 1))}
        className="min-h-9 min-w-10 rounded-md border border-primary/30 bg-background px-2 font-semibold text-primary disabled:opacity-40">A-</button>
      <output className="min-w-12 text-center text-xs tabular-nums" aria-live="polite">{Math.round(fontScale * 100)} %</output>
      <button type="button" aria-label="A+" title={t('fontSize')} disabled={fontStep >= 6}
        onClick={() => setFontStep(step => Math.min(6, step + 1))}
        className="min-h-9 min-w-10 rounded-md border border-primary/30 bg-background px-2 font-semibold text-primary disabled:opacity-40">A+</button>
    </div>
    <div ref={ref} className="visual-memorization" style={{ flex: '1 1 0', minHeight: 0, ['--visual-text-scale' as string]: fontScale }} data-riwaya={riwaya} data-crowded={sideShare < 0.25 ? '' : undefined} role="region" aria-label={t('visualMemorization')}>
    {(['top', 'right', 'left', 'bottom'] as const).map(region => <div key={region} className={`visual-verses visual-verses--${region}`} dir="rtl"
      onTouchStart={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}>
      {regions[region].map(item => {
        const active = !!playing && item.surah === currentSurah && item.audioVerses.includes(currentVerse ?? 0);
        return <div key={`${item.surah}:${item.verse}`} aria-current={active ? 'true' : undefined}
          data-visual-verse={`${item.surah}:${item.verse}`}
          className={cn('visual-verse tajweed-text', active && 'visual-verse--active')}
          style={{ ['--visual-weight' as string]: Math.max(30, item.html.replace(/<[^>]*>/g, '').length), backgroundColor: item.theme ? `hsl(${item.theme.bgHsl})` : 'hsl(var(--card))', borderColor: item.theme ? `hsl(${item.theme.hsl})` : 'hsl(var(--primary) / .4)' }}>
          <div className="visual-verse-head flex shrink-0 items-center justify-center gap-1">
            <span className="text-[0.7em] font-sans text-muted-foreground">{item.surah}:{item.verse}</span>
          <button type="button" aria-label={`${t('play')} ${item.surah}:${item.verse}`} aria-current={active ? 'true' : undefined}
            onClick={() => {
              const start = item.audioVerses[0] ?? item.verse;
              const end = item.audioVerses.at(-1) ?? start;
              if (end !== start) onPlay(item.surah, start, end);
              else onPlay(item.surah, start);
            }}
            className="visual-verse-play flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-primary/30 text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <Play className="h-4 w-4" aria-hidden="true" />
          </button>
          </div>
          <button type="button" className="visual-verse-text block w-full rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            aria-label={`${t('translationTafsir')} ${item.surah}:${item.verse}`}
            onClick={() => onTafsir(item.surah, item.verse)}>
          <span lang="ar" dangerouslySetInnerHTML={{ __html: sanitizeTajweedHtml(colorAllahName(item.html)) }} />
          </button>
        </div>;
      })}
    </div>)}
    <div className="visual-memorization-page">{children}</div>
  </div></div>;
}