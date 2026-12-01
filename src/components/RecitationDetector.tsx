import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Mic, ScanSearch, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { loadHifzCorpus } from '@/lib/hifzPlan';
import { buildRecitationIndex, detectRecitation, type RecitationIndex } from '@/lib/recitationDetection';
import { startNativeHifzSpeech } from '@/lib/hifzNativeSpeech';
import type { SearchVerse } from '@/lib/quranSearch';
import { surahs } from '@/data/surahs';

interface Props {
  onDetected: (location: SearchVerse) => void;
  onBeforeListen?: () => void;
  disabled?: boolean;
  compact?: boolean;
}
export function RecitationDetector({ onDetected, onBeforeListen, disabled, compact }: Props) {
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
  const stop = () => { session.current++; cleanup.current?.(); cleanup.current = null; setListening(false); };
  useEffect(() => () => { session.current++; cleanup.current?.(); }, []);
  const choose = (location: SearchVerse) => { stop(); setOpen(false); callback.current(location); };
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
      if (!Ctor) {
        if (Capacitor.getPlatform() !== 'android') { fail('La reconnaissance vocale n’est pas disponible sur cet appareil.'); return; }
        const nativeStop = await startNativeHifzSpeech(receive, fail);
        if (session.current !== id) { await nativeStop(); return; }
        cleanup.current = () => { void nativeStop().catch(() => undefined); };
        return;
      }
      const rec = new Ctor();
      rec.lang = 'ar-SA'; rec.continuous = true; rec.interimResults = true;
      let final = '';
      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) final += ' ' + event.results[i][0].transcript;
          else interim += ' ' + event.results[i][0].transcript;
        }
        receive(final + interim);
      };
      rec.onerror = (event: any) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        fail(event.error === 'not-allowed' ? 'Autorisez le microphone pour détecter la récitation.'
          : 'L’écoute s’est arrêtée. Vérifiez le microphone et la disponibilité du moteur vocal arabe, puis réessayez.');
      };
      rec.onend = () => { if (session.current === id) { try { rec.start(); } catch { fail('L’écoute s’est arrêtée. Réessayez.'); } } };
      cleanup.current = () => { rec.onend = null; rec.onresult = null; rec.onerror = null; rec.abort(); };
      rec.start();
    } catch { if (session.current === id) { stop(); setError('Impossible de démarrer l’écoute. Vérifiez le microphone puis réessayez.'); } }
  };
  return <>
    <Button variant="outline" size={compact ? 'icon' : 'sm'} disabled={disabled} title="Détection automatique · التعرف على التلاوة" aria-label="Détection automatique de la récitation" className={compact ? 'h-6 w-6 shrink-0 rounded-full border-accent text-primary' : 'gap-2'} onClick={() => { setOpen(true); setError(''); setText(''); setMatches([]); }}>
      <ScanSearch className="h-4 w-4" />{!compact && 'Détection automatique · التعرف على التلاوة'}
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!value) stop(); setOpen(value); }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-1.5rem)] overflow-y-auto">
        <DialogHeader><DialogTitle>Détection de la récitation · التعرف على التلاوة</DialogTitle><DialogDescription>{listening ? 'Écoute en cours…' : 'Récitation'}</DialogDescription></DialogHeader>
        {text && <p dir="rtl" lang="ar" className="break-words font-amiri text-xl">{text}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {matches.length > 1 && <div className="space-y-2"><p className="text-sm text-muted-foreground">Passage présent à plusieurs endroits</p>{matches.map(location => <Button key={`${location.surah}:${location.verse}`} variant="outline" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => choose(location)}>{surahs.find(s => s.number === location.surah)?.name} · verset {location.verse} · page {location.page}</Button>)}</div>}
        {error && <p className="text-xs text-muted-foreground">Hors ligne : un moteur vocal arabe installé sur l’appareil est nécessaire. Certains appareils exigent une connexion pour la reconnaissance vocale.</p>}
        <Button onClick={listening ? stop : start} className="gap-2">{listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}{listening ? 'Arrêter' : 'Écouter'}</Button>
      </DialogContent>
    </Dialog>
  </>;
}