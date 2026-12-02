import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Mic, ScanSearch, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { loadHifzCorpus } from '@/lib/hifzPlan';
import { buildRecitationIndex, detectRecitation, type RecitationIndex } from '@/lib/recitationDetection';
import { startNativeHifzSpeech } from '@/lib/hifzNativeSpeech';
import { isAppleTouchDevice } from '@/lib/appleDevice';
import { DictationField } from '@/components/DictationField';
import type { SearchVerse } from '@/lib/quranSearch';
import { surahs } from '@/data/surahs';
import { useAppLang } from '@/lib/i18n';

interface Props {
  onDetected: (location: SearchVerse) => void;
  onBeforeListen?: () => void;
  disabled?: boolean;
  compact?: boolean;
}
export function RecitationDetector({ onDetected, onBeforeListen, disabled, compact }: Props) {
  const lang = useAppLang();
  const L = (fr: string, ar: string, en: string) => lang === 'ar' ? ar : lang === 'en' ? en : fr;
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [matches, setMatches] = useState<SearchVerse[]>([]);
  const session = useRef(0);
  const cleanup = useRef<(() => void) | null>(null);
  const index = useRef<RecitationIndex | null>(null);
  const callback = useRef(onDetected);
  callback.current = onDetected;
  const apk = Capacitor.getPlatform() === 'android';
  const hasSpeechEngine = typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  // iPhone / iPad Safari exposes no speech engine: the keyboard dictation microphone is used instead.
  const dictationMode = !hasSpeechEngine && !apk && isAppleTouchDevice();
  const stop = () => { session.current++; cleanup.current?.(); cleanup.current = null; setListening(false); };
  useEffect(() => () => { session.current++; cleanup.current?.(); }, []);
  const choose = (location: SearchVerse) => { stop(); setOpen(false); callback.current(location); };
  // The spelling index must exist before the first dictated word, so build it as soon as the dialog opens.
  useEffect(() => {
    if (!dictationMode || index.current) return;
    let alive = true;
    void loadHifzCorpus().then(buildRecitationIndex).then(i => { if (alive) index.current = i; }).catch(() => undefined);
    return () => { alive = false; };
  }, [dictationMode]);
  const onDictated = (value: string) => {
    setText(value);
    if (!index.current) return;
    const found = detectRecitation(index.current, value);
    setMatches(found);
    if (found.length === 1) choose(found[0]);
  };
  const start = async () => {
    stop(); onBeforeListen?.();
    setText(''); setError(''); setMatches([]); setListening(true);
    const id = session.current;
    try {
      index.current ??= buildRecitationIndex(await loadHifzCorpus());
      if (session.current !== id) return;
      const receive = (heard: string) => {
        if (session.current !== id || !index.current) return;
        setText(heard);
        const found = detectRecitation(index.current, heard);
        setMatches(found);
        if (found.length === 1) choose(found[0]);
      };
      const fail = (message: string) => { if (session.current !== id) return; stop(); setError(message); };
      const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const startNative = async () => {
        try {
          const nativeStop = await startNativeHifzSpeech(receive, fail);
          if (session.current !== id) { await nativeStop(); return; }
          cleanup.current = () => { void nativeStop().catch(() => undefined); };
        } catch (e) { fail(e instanceof Error ? e.message : L('Impossible de démarrer l’écoute.','تعذر بدء الاستماع.','Could not start listening.')); }
      };
      if (!Ctor) {
        if (!apk) {
          // iPhone / iPad: the dictation field below takes the recitation instead.
          if (dictationMode) { stop(); return; }
          fail(L('La reconnaissance vocale n’est pas disponible sur cet appareil.','التعرف الصوتي غير متاح على هذا الجهاز.','Speech recognition is not available on this device.')); return;
        }
        await startNative();
        return;
      }
      const rec = new Ctor();
      let heard = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
      // Inside the APK the WebView recognizer can stay silent: switch to Android's own speech service.
      const switchToNative = () => {
        clearTimeout(fallbackTimer);
        if (!apk || heard || session.current !== id) return;
        rec.onend = null; rec.onresult = null; rec.onerror = null;
        try { rec.abort(); } catch { /* ignore */ }
        void startNative();
      };
      rec.lang = 'ar-SA'; rec.continuous = true; rec.interimResults = true;
      let final = '';
      rec.onresult = (event: any) => {
        heard = true; clearTimeout(fallbackTimer);
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) final += ' ' + event.results[i][0].transcript;
          else interim += ' ' + event.results[i][0].transcript;
        }
        receive(final + interim);
      };
      rec.onerror = (event: any) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        if (apk && !heard) { switchToNative(); return; }
        fail(event.error === 'not-allowed' ? L('Autorisez le microphone pour détecter la récitation.','اسمح باستخدام الميكروفون للتعرف على التلاوة.','Allow the microphone to detect the recitation.')
          : L('L’écoute s’est arrêtée. Vérifiez le microphone et le moteur vocal arabe, puis réessayez.','توقف الاستماع. تحقق من الميكروفون ومحرك الصوت العربي ثم أعد المحاولة.','Listening stopped. Check the microphone and Arabic speech engine, then retry.'));
      };
      rec.onend = () => { if (session.current === id) { try { rec.start(); } catch { fail(L('L’écoute s’est arrêtée. Réessayez.','توقف الاستماع. أعد المحاولة.','Listening stopped. Try again.')); } } };
      cleanup.current = () => { clearTimeout(fallbackTimer); rec.onend = null; rec.onresult = null; rec.onerror = null; rec.abort(); };
      rec.start();
      if (apk) fallbackTimer = setTimeout(switchToNative, 6000);
    } catch { if (session.current === id) { stop(); setError(L('Impossible de démarrer l’écoute. Vérifiez le microphone puis réessayez.','تعذر بدء الاستماع. تحقق من الميكروفون ثم أعد المحاولة.','Could not start listening. Check the microphone and retry.')); } }
  };
  return <>
    <Button variant="outline" size={compact ? 'icon' : 'sm'} disabled={disabled} title={L('Recherche audio','البحث الصوتي','Audio search')} aria-label={L('Recherche audio de la récitation','البحث الصوتي عن التلاوة','Audio search of the recitation')} className={compact ? 'h-6 w-6 shrink-0 rounded-full border-accent text-primary' : 'gap-2'} onClick={() => { setOpen(true); void start(); }}>
      <ScanSearch className="h-4 w-4" />{!compact && L('Recherche audio','البحث الصوتي','Audio search')}
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!value) stop(); setOpen(value); }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-1.5rem)] overflow-y-auto">
        <DialogHeader><DialogTitle>{L('Recherche audio','البحث الصوتي','Audio search')}</DialogTitle><DialogDescription>{listening ? L('Écoute en cours…','جارٍ الاستماع…','Listening…') : L('Récitez un passage','اتلُ مقطعًا','Recite a passage')}</DialogDescription></DialogHeader>
        {text && <p dir="rtl" lang="ar" className="break-words font-amiri text-xl">{text}</p>}
        {dictationMode && <DictationField value={text} onChange={onDictated} autoFocus rows={4} />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {matches.length > 1 && <div className="space-y-2"><p className="text-sm text-muted-foreground">{L('Passage présent à plusieurs endroits','المقطع موجود في عدة مواضع','Passage found in several places')}</p>{matches.map(location => <Button key={`${location.surah}:${location.verse}`} variant="outline" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => choose(location)}>{surahs.find(s => s.number === location.surah)?.name} · {L('verset','آية','verse')} {location.verse} · {L('page','صفحة','page')} {location.page}</Button>)}</div>}
        {error && <p className="text-xs text-muted-foreground">{L('Hors ligne : un moteur vocal arabe installé sur l’appareil est nécessaire.','دون إنترنت: يلزم محرك صوت عربي مثبت على الجهاز.','Offline: an Arabic speech engine installed on the device is required.')}</p>}
        {!dictationMode && <Button onClick={listening ? stop : start} className="gap-2">{listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}{listening ? L('Arrêter','إيقاف','Stop') : L('Écouter','استماع','Listen')}</Button>}
      </DialogContent>
    </Dialog>
  </>;
}