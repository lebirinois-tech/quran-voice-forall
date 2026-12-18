import { useEffect, useRef, type ReactNode } from 'react';
import { visualVerseRegions } from '@/lib/visualMemorization';
import { sanitizeTajweedHtml } from '@/lib/sanitize';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { QuranTheme } from '@/data/quranThemes';
import { Play } from 'lucide-react';

export interface VisualVerse { surah: number; verse: number; audioVerses: number[]; html: string; theme: QuranTheme | null }
interface Props {
  enabled: boolean;
  verses: VisualVerse[];
  currentSurah: number;
  currentVerse?: number;
  playing?: boolean;
  onPlay: (surah: number, verse: number, endVerse?: number) => void;
  onTafsir: (surah: number, verse: number) => void;
  children: ReactNode;
}

export function VisualMemorization({ enabled, verses, currentSurah, currentVerse, playing, onPlay, onTafsir, children }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (enabled && playing) ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [enabled, playing, currentSurah, currentVerse]);
  if (!enabled) return <>{children}</>;
  const regions = visualVerseRegions(verses);
  return <div ref={ref} className="visual-memorization" role="region" aria-label={t('visualMemorization')}>
    {(['top', 'right', 'bottom', 'left'] as const).map(region => <div key={region} className={`visual-verses visual-verses--${region}`} dir="rtl"
      onTouchStart={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}>
      {regions[region].map(item => {
        const active = !!playing && item.surah === currentSurah && item.audioVerses.includes(currentVerse ?? 0);
        return <div key={`${item.surah}:${item.verse}`} aria-current={active ? 'true' : undefined}
          data-visual-verse={`${item.surah}:${item.verse}`}
          className={cn('visual-verse tajweed-text', active && 'visual-verse--active')}
          style={{ backgroundColor: item.theme ? `hsl(${item.theme.bgHsl})` : 'hsl(var(--card))', borderColor: item.theme ? `hsl(${item.theme.hsl})` : 'hsl(var(--primary) / .4)' }}>
          <div className="flex shrink-0 items-center justify-center gap-1">
            <span className="text-[0.7em] font-sans text-muted-foreground">{item.surah}:{item.verse}</span>
          <button type="button" aria-label={`${t('play')} ${item.surah}:${item.verse}`} aria-current={active ? 'true' : undefined}
            onClick={() => {
              const start = item.audioVerses[0] ?? item.verse;
              const end = item.audioVerses.at(-1) ?? start;
              if (end !== start) onPlay(item.surah, start, end);
              else onPlay(item.surah, start);
            }}
            className="flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-primary/30 text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <Play className="h-4 w-4" aria-hidden="true" />
          </button>
          </div>
          <button type="button" className="visual-verse-text block w-full rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            aria-label={`${t('translationTafsir')} ${item.surah}:${item.verse}`}
            onClick={() => onTafsir(item.surah, item.verse)}>
          <span lang="ar" dangerouslySetInnerHTML={{ __html: sanitizeTajweedHtml(item.html) }} />
          </button>
        </div>;
      })}
    </div>)}
    <div className="visual-memorization-page">{children}</div>
  </div>;
}