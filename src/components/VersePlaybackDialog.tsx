import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { surahs } from '@/data/surahs';
import { compareLocations, type QuranLocation } from '@/lib/recitationSession';

export interface VersePlaybackRequest { surah: number; verse: number; endVerse?: number }
export function VersePlaybackDialog({ request, speed, onClose, onStart }: {
  request: VersePlaybackRequest; speed: number; onClose: () => void;
  onStart: (count: number, speed: number, start: QuranLocation, end: QuranLocation) => void;
}) {
  const t = useT();
  const [count, setCount] = useState(1);
  const [chosenSpeed, setChosenSpeed] = useState(speed);
  const [scope, setScope] = useState<'verse' | 'range'>('verse');
  const [start, setStart] = useState<QuranLocation>({ surah: request.surah, verse: request.verse });
  const [end, setEnd] = useState<QuranLocation>({ surah: request.surah, verse: request.endVerse ?? request.verse });
  const validLocation = (location: QuranLocation) => Number.isInteger(location.verse) && location.verse >= 1 && location.verse <= surahs[location.surah - 1].versesCount;
  const validRange = validLocation(start) && validLocation(end) && compareLocations(start, end) <= 0;
  const singleStart = { surah: request.surah, verse: request.verse };
  const singleEnd = { surah: request.surah, verse: request.endVerse ?? request.verse };
  const locationFields = (location: QuranLocation, change: (value: QuranLocation) => void, first: boolean) => <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
    <label className="grid gap-1 text-sm">{t(first ? 'startSurah' : 'stopSurah')}
      <select className="h-10 min-w-0 rounded-md border border-input bg-background px-2" value={location.surah}
        onChange={event => change({ surah: Number(event.target.value), verse: 1 })}>
        {surahs.map(s => <option key={s.number} value={s.number}>{s.number}. {t.lang === 'ar' ? s.nameArabic : t.lang === 'en' ? s.englishName : s.name}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-sm">{t(first ? 'startVerse' : 'stopVerse')}
      <input type="number" min={1} max={surahs[location.surah - 1].versesCount} step={1}
        className="h-10 min-w-0 rounded-md border border-input bg-background px-2" value={location.verse || ''}
        onChange={event => change({ ...location, verse: Number(event.target.value) })} />
    </label>
  </div>;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="z-[120] max-w-[min(24rem,calc(100vw-2rem))] rounded-xl max-h-[calc(100dvh-2rem)] overflow-y-auto" dir={t.lang === 'ar' ? 'rtl' : 'ltr'}>
      <DialogTitle>{t('chooseReading')}</DialogTitle>
      <DialogDescription>{t('play')} {request.surah}:{request.verse}</DialogDescription>
      <label className="grid gap-2 text-sm">{t('playbackScope')}
        <select className="h-11 rounded-md border border-input bg-background px-3" value={scope} onChange={event => setScope(event.target.value as 'verse' | 'range')}>
          <option value="verse">{t('playSingleVerse')}</option>
          <option value="range">{t('playVerseRange')}</option>
        </select>
      </label>
      {scope === 'range' && <div className="grid gap-2">
        {locationFields(start, setStart, true)}
        {locationFields(end, setEnd, false)}
        {!validRange && <p role="alert" className="text-sm text-destructive">{t('invalidStop')}</p>}
      </div>}
      <label className="grid gap-2 text-sm">{t('repeatCount')}
        <select className="h-11 rounded-md border border-input bg-background px-3" value={count} onChange={e => setCount(Number(e.target.value))}>
          {[1, 2, 3, 5, 10, 20, 0].map(n => <option key={n} value={n}>{n === 0 ? `∞ ${t('infinite')}` : `${n} ${t('times')}`}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-sm">{t('speed')}
        <select className="h-11 rounded-md border border-input bg-background px-3" value={chosenSpeed} onChange={e => setChosenSpeed(Number(e.target.value))}>
          {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map(n => <option key={n} value={n}>{n}×</option>)}
        </select>
      </label>
      <Button disabled={scope === 'range' && !validRange} onClick={() => onStart(count, chosenSpeed, scope === 'range' ? start : singleStart, scope === 'range' ? end : singleEnd)}>{t('play')}</Button>
      <Button variant="outline" onClick={onClose}>{t('cancel')}</Button>
    </DialogContent>
  </Dialog>;
}