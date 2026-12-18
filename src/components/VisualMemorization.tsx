import { useEffect, useRef, type ReactNode } from 'react';
import { visualVerseRegions } from '@/lib/visualMemorization';
import { sanitizeTajweedHtml } from '@/lib/sanitize';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { QuranTheme } from '@/data/quranThemes';

export interface VisualVerse { surah: number; verse: number; audioVerses: number[]; html: string; theme: QuranTheme | null }
interface Props {
  enabled: boolean;
  verses: VisualVerse[];
  currentSurah: number;
  currentVerse?: number;
  playing?: boolean;
  onPlay: (surah: number, verse: number) => void;
  children: ReactNode;
}

export function VisualMemorization({ enabled, verses, currentSurah, currentVerse, playing, onPlay, children }: Props) {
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
        return <button key={`${item.surah}:${item.verse}`} type="button"
          aria-label={`${t('play')} ${item.surah}:${item.verse}`} aria-current={active ? 'true' : undefined}
          data-visual-verse={`${item.surah}:${item.verse}`}
          onClick={() => onPlay(item.surah, item.audioVerses[0] ?? item.verse)}
          className={cn('visual-verse tajweed-text', active && 'visual-verse--active')}
          style={{ backgroundColor: item.theme ? `hsl(${item.theme.bgHsl})` : 'hsl(var(--card))', borderColor: item.theme ? `hsl(${item.theme.hsl})` : 'hsl(var(--primary) / .4)' }}>
          <span className="block text-[0.7em] font-sans text-muted-foreground">{item.surah}:{item.verse}</span>
          <span lang="ar" dangerouslySetInnerHTML={{ __html: sanitizeTajweedHtml(item.html) }} />
        </button>;
      })}
    </div>)}
    <div className="visual-memorization-page">{children}</div>
  </div>;
}