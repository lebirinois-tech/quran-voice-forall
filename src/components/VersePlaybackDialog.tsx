import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';

export interface VersePlaybackRequest { surah: number; verse: number; endVerse?: number }
export function VersePlaybackDialog({ request, speed, onClose, onStart }: {
  request: VersePlaybackRequest; speed: number; onClose: () => void;
  onStart: (count: number, speed: number) => void;
}) {
  const t = useT();
  const [count, setCount] = useState(1);
  const [chosenSpeed, setChosenSpeed] = useState(speed);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="z-[120] max-w-[min(24rem,calc(100vw-2rem))] rounded-xl" dir={t.lang === 'ar' ? 'rtl' : 'ltr'}>
      <DialogTitle>{t('verseRepeat')}</DialogTitle>
      <DialogDescription>{t('play')} {request.surah}:{request.verse}</DialogDescription>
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
      <Button onClick={() => onStart(count, chosenSpeed)}>{t('play')}</Button>
      <Button variant="outline" onClick={onClose}>{t('cancel')}</Button>
    </DialogContent>
  </Dialog>;
}