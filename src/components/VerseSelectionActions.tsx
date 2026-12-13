import { useState } from 'react';
import { BookOpen, ListChecks, Mic, Pause, Play, SlidersHorizontal, Trash2, Volume2, X } from 'lucide-react';
import { useHifzKept } from '@/hooks/useHifzKept';
import { deleteHifzKept, keptOverlapping, toggleHifzKeptAudio } from '@/lib/hifzKept';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { ParagraphTafsir } from './ParagraphTafsir';
import { useT } from '@/lib/i18n';
import { selectionSegments, type VerseSelection } from '@/lib/verseSelection';

export function VerseSelectionActions({ selection, onCancel, onListen, onMemorize, onChooseRange, onReview }: {
  selection: VerseSelection | null; onCancel: () => void; onListen: () => void; onMemorize?: () => void;
  onChooseRange?: () => void; onReview?: () => void;
}) {
  const kept = useHifzKept();
  const t = useT();
  const [view, setView] = useState<'actions' | 'tafsir'>('actions');
  const [lang, setLang] = useState<'ar' | 'fr' | 'en'>(t.lang);
  if (!selection) return null;
  const label = `${selection.start.surah}:${selection.start.verse}${selection.end ? ` — ${selection.end.surah}:${selection.end.verse}` : ''}`;
  const keptHere = selection.end ? keptOverlapping(kept.records, selectionSegments(selection).map(s => ({ surah: s.surah, from: s.start, to: s.end }))) : [];
  const cancel = () => { setView('actions'); onCancel(); };
  const startLabel = t.lang === 'ar' ? 'بداية المقطع' : t.lang === 'en' ? 'Passage start' : 'Début du passage';
  return <>
    {!selection.end && <div className="fixed left-1/2 top-2 z-[110] flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-2 rounded-md border border-secondary bg-background px-3 py-1 text-sm text-foreground shadow-md" role="status">
      <span className="whitespace-nowrap">{startLabel} · {label}</span>
      <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={t('cancel')} onClick={cancel}><X className="h-4 w-4" /></Button>
    </div>}
    <Dialog open={!!selection.end} onOpenChange={open => { if (!open) cancel(); }}>
      <DialogContent className="z-[120] max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{view === 'tafsir' ? t('tafsir') : (t.lang === 'ar' ? 'المقطع المحدد' : t.lang === 'en' ? 'Selected passage' : 'Plage sélectionnée')} · {label}</DialogTitle></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button className="gap-2" onClick={() => { onListen(); cancel(); }}><Play className="h-4 w-4" />{t.lang === 'ar' ? 'استماع للمقطع' : t.lang === 'en' ? 'Listen to passage' : 'Écouter la plage'}</Button>
          {onMemorize && <Button variant="secondary" className="gap-2" onClick={() => { onMemorize(); cancel(); }}><Mic className="h-4 w-4" />{t.lang === 'ar' ? 'حفظ المقطع' : t.lang === 'en' ? 'Memorize passage' : 'Mémoriser la plage'}</Button>}
          {onChooseRange && <Button variant="outline" className="h-auto whitespace-normal gap-2" onClick={() => { cancel(); onChooseRange(); }}><SlidersHorizontal className="h-4 w-4 shrink-0" />{t.lang === 'ar' ? 'اختيار مجال الحفظ' : t.lang === 'en' ? 'Choose memorization range' : 'Choisir une plage de mémorisation'}</Button>}
          {onReview && <Button variant="outline" className="gap-2" onClick={() => { cancel(); onReview(); }}><ListChecks className="h-4 w-4" />{t.lang === 'ar' ? 'المتابعة والمراجعة' : t.lang === 'en' ? 'Tracking & review' : 'Suivi & révision'}</Button>}
          <Button variant="outline" className="gap-2" onClick={() => setView('tafsir')}><BookOpen className="h-4 w-4" />{t('tafsir')}</Button>
          <Button variant="ghost" className="gap-2" onClick={cancel}><X className="h-4 w-4" />{t('cancel')}</Button>
        </div>
        {view === 'actions' && keptHere.map(record => (
          <div key={record.key} className="flex items-center gap-2 rounded-md border border-border bg-card p-2 text-sm">
            <Volume2 className="h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">{t.lang === 'ar' ? 'تسجيلي' : t.lang === 'en' ? 'My recording' : 'Mon enregistrement'} · {record.ranges.map(r => `${r.surah}:${r.from}–${r.to}`).join(', ')} · {record.score}%</span>
            {record.audio && <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label={t.lang === 'ar' ? 'الاستماع إلى تسجيلي' : t.lang === 'en' ? 'Listen to my recording' : 'Écouter mon enregistrement'} onClick={() => toggleHifzKeptAudio(record.key)}>{kept.playing === record.key ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>}
            <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label={t.lang === 'ar' ? 'حذف تسجيلي' : t.lang === 'en' ? 'Delete my recording' : 'Supprimer mon enregistrement'} onClick={() => { void deleteHifzKept(record.key); }}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        {view === 'tafsir' && <>
          <div className="flex gap-1" role="group" aria-label={t('language')}>
            {(['ar', 'fr', 'en'] as const).map(l => <Button key={l} size="sm" variant={lang === l ? 'default' : 'outline'} onClick={() => setLang(l)}>{l === 'ar' ? 'العربية' : l === 'fr' ? 'Français' : 'English'}</Button>)}
          </div>
          {selectionSegments(selection).map(segment => <ParagraphTafsir key={`${segment.surah}:${segment.start}:${segment.end}`} paragraph={segment} lang={lang} />)}
        </>}
      </DialogContent>
    </Dialog>
  </>;
}