import { Check, Pause, Play } from 'lucide-react';
import { useHifzKept } from '@/hooks/useHifzKept';
import { keptMarkFor, toggleHifzKeptAudio } from '@/lib/hifzKept';
import { useAppLang } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

/**
 * Sign on a verse whose recitation was kept; the verse opening the passage carries the replay icon.
 * `floating` sits above the verse-end circle without taking room, so Mushaf line breaks never move.
 */
export function HifzKeptMark({ surah, verse, floating = false }: { surah: number; verse: number; floating?: boolean }) {
  const { records, playing } = useHifzKept();
  const lang = useAppLang();
  const mark = keptMarkFor(records, surah, verse);
  if (!mark) return null;
  const L = (fr: string, ar: string, en: string) => lang === 'ar' ? ar : lang === 'en' ? en : fr;
  const place = floating ? 'absolute left-1/2 -translate-x-1/2 z-[1]' : 'shrink-0';
  if (mark.first && mark.record.audio) {
    const active = playing === mark.record.key;
    return (
      <Button
        variant="default"
        size="icon"
        type="button"
        data-hifz-kept="play"
        aria-label={active ? L('Arrêter mon enregistrement', 'إيقاف تسجيلي', 'Stop my recording') : L('Écouter mon enregistrement', 'الاستماع إلى تسجيلي', 'Listen to my recording')}
        onClick={event => { event.stopPropagation(); toggleHifzKeptAudio(mark.record.key); }}
        onKeyDown={event => event.stopPropagation()}
        className={cn(place, floating ? '-top-[1.5em] size-[1.9em]' : 'h-7 w-7', 'gap-0 rounded-full p-0 [&_svg]:size-[58%]')}
      >
        {active ? <Pause className="size-[58%]" /> : <Play className="size-[58%]" />}
      </Button>
    );
  }
  return (
    <span
      data-hifz-kept="mark"
      role="img"
      aria-label={L('Verset mémorisé', 'آية محفوظة', 'Memorized verse')}
      className={cn(place, floating ? '-top-[0.75em] size-[1em]' : 'h-5 w-5', 'inline-flex items-center justify-center rounded-full bg-secondary text-secondary-foreground')}
    >
      <Check className="size-[70%]" strokeWidth={3} />
    </span>
  );
}
