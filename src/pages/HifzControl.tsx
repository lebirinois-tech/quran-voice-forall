import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Mic, Square, RotateCcw, Loader2, Trash2, X, Save, Volume2, Play, Pause } from 'lucide-react';
import { saveHifzKept } from '@/lib/hifzKept';
import { Button } from '@/components/ui/button';
import { surahs } from '@/data/surahs';
import { hafsDisplayText } from '@/lib/hafsDisplay';
import { applyAutoTajweed } from '@/lib/autoTajweed';
import { sanitizeTajweedHtml } from '@/lib/sanitize';
import { colorAllahName } from '@/lib/allahNameColor';
import { alignRecitation, recitationScore, type WordStatus } from '@/lib/hifzMatcher';
import { cn } from '@/lib/utils';
import { HifzPlanDashboard } from '@/components/HifzPlanDashboard';
import { useHifzPlan } from '@/contexts/HifzPlanContext';
import { createHifzEntry, reviewHifzEntry, loadHifzCorpus, scoreToGrade, type HifzCorpus, type HifzRange } from '@/lib/hifzPlan';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { Capacitor } from '@capacitor/core';
import { Input } from '@/components/ui/input';
import { loadMedinaPages, type PackedPages } from '@/hooks/useHafsMedinaWordLines';
import { hifzPageWords, hifzRangesForPages, type HifzPageWord } from '@/lib/hifzPageWords';
import { finishHifzRecording } from '@/lib/hifzRecording';
import { HifzMushafPage } from '@/components/HifzMushafPage';
import { activeHifzGroup } from '@/lib/hifzPages';
import { startNativeHifzSpeech, nativeSharedRecordingAvailable, finishNativeHifzRecording } from '@/lib/hifzNativeSpeech';
import { useHafsVerseThemes } from '@/hooks/useHafsVerseThemes';
import { getPrimaryThemeForVerse, getThemeById } from '@/data/quranThemes';
import { RecitationDetector } from '@/components/RecitationDetector';
import { useAppLang } from '@/lib/i18n';
import { Switch } from '@/components/ui/switch';
import { getHifzBest, putHifzBest, deleteHifzBestAudio, isBetterAttempt, type HifzBest } from '@/lib/hifzBest';
import { isAppleTouchDevice } from '@/lib/appleDevice';
import { hifzInputMode, shouldReleaseRecordingForTracking } from '@/lib/hifzInputMode';
import { DictationField } from '@/components/DictationField';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RecordingEffectsPlayer } from '@/components/RecordingEffectsPlayer';
import { recordingToMp3 } from '@/lib/recordingMp3';

interface Word extends HifzPageWord { html: string }

// Set when a recorder opened before the first words kept the microphone from the recognizer on this device.
const EARLY_RECORDER_BLOCKED_KEY = 'hifz-early-recorder-blocked';

const STATUS_CLASS: Record<WordStatus, string> = {
  pending: '',
  ok: 'bg-primary/15',
  approx: 'bg-accent/40 ring-1 ring-accent',
  wrong: 'bg-destructive/30 ring-2 ring-destructive',
  missed: 'bg-destructive/20 ring-1 ring-destructive line-through decoration-destructive',
};

const SpeechRecognitionCtor = typeof window !== 'undefined'
  ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
  : undefined;

/** Memorization opened from a passage selected in the reader: same engine, no settings, icon bar at the bottom. */
export interface HifzEmbedded { ranges: HifzRange[]; label: string; view: 'pages' | 'verses'; onClose: () => void }

const HifzControl = ({ embedded }: { embedded?: HifzEmbedded } = {}) => {
  const plan = useHifzPlan();
  const [params, setParams] = useSearchParams();
  const tab = !embedded && params.get('tab') === 'plan' ? 'plan' : 'control';
  const entryId = embedded ? null : params.get('entry');
  const trackedEntry = plan.entries.find(e => e.id === entryId);
  const [corpus, setCorpus] = useState<HifzCorpus | null>(null);
  const [medinaPages, setMedinaPages] = useState<PackedPages | null>(null);
  const [loadError, setLoadError] = useState('');
  const [reviewSaved, setReviewSaved] = useState(false);
  const initialSurah = (() => {
    const n = Number(new URLSearchParams(window.location.search).get('surah'));
    return Number.isInteger(n) && n >= 1 && n <= 114 ? n : 1;
  })();
  const [surah, setSurah] = useState(initialSurah);
  const initialPage = Number(params.get('page') ?? params.get('pageStart'));
  const validPage = !embedded && Number.isInteger(initialPage) && initialPage >= 1 && initialPage <= 604;
  const detected = !embedded && params.get('detected') === '1';
  const [scope, setScope] = useState<'surah' | 'pages'>(validPage && !detected ? 'pages' : 'surah');
  const [pageStart, setPageStart] = useState(validPage ? initialPage : 1);
  const [pageEnd, setPageEnd] = useState(() => {
    const end = Number(params.get('pageEnd'));
    return validPage && Number.isInteger(end) && end >= initialPage && end <= 604 ? end : validPage ? initialPage : 1;
  });
  const [from, setFrom] = useState(() => detected ? Math.max(1, Number(params.get('verse')) || 1) : 1);
  const [to, setTo] = useState(() => detected ? (surahs.find(s => s.number === initialSurah)?.versesCount ?? 1) : Math.min(7, surahs.find((s) => s.number === initialSurah)?.versesCount ?? 7));
  const [mode, setMode] = useState<'verses' | 'pages'>(embedded?.view ?? 'pages');
  const [listening, setListening] = useState(false);
  const [finished, setFinished] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const recRef = useRef<any>(null);
  // Standard speech recognition (with simultaneous recording) stays the default wherever it exists;
  // the native Android bridge is only a fallback for devices without it (Android TV boxes).
  const nativeAndroid = Capacitor.getPlatform() === 'android' && !SpeechRecognitionCtor;
  // Android grants the microphone to one consumer at a time: a parallel MediaRecorder silences
  // SpeechRecognition (0 words revealed), so on Android the microphone stays dedicated to recognition.
  const androidDevice = Capacitor.getPlatform() === 'android'
    || (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent));
  // Inside the APK the WebView may expose a recognizer that never delivers words: fall back to the native bridge.
  const capacitorAndroid = Capacitor.getPlatform() === 'android';
  const appleTouch = isAppleTouchDevice();
  // iPhone / iPad Safari exposes no speech engine: the keyboard dictation microphone feeds the same matcher.
  const inputMode = hifzInputMode({ speechRecognition: !!SpeechRecognitionCtor, capacitorAndroid, appleTouch });
  const speechAvailable = inputMode !== 'none';
  const dictationMode = inputMode === 'dictation';
  const nativeStopRef = useRef<(() => Promise<void>) | null>(null);
  const sessionRef = useRef(0);
  const [starting, setStarting] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const finalRef = useRef('');
  const wantRef = useRef(false);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const closeRecordingRef = useRef<(() => void) | null>(null);
  const [recordingTail, setRecordingTail] = useState(false);
  const [recordingProcessing, setRecordingProcessing] = useState(false);
  const recordingRequestRef = useRef(0);
  // APK on Android 13+: one native capture feeds both the recognizer and the recording.
  const nativeRecordRef = useRef(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  // End-of-recitation menu: opens by itself once the recording of the passage is ready.
  const [endMenuOpen, setEndMenuOpen] = useState(false);
  const endMenuShownRef = useRef<string | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const appliedDetectionRef = useRef('');
  const [audioExt, setAudioExt] = useState('webm');
  const audioBlobRef = useRef<Blob | null>(null);
  const [best, setBest] = useState<HifzBest | null>(null);
  const [bestUrl, setBestUrl] = useState<string | null>(null);
  const bestSavedRef = useRef(false);
  const lang = useAppLang();
  const L = (fr: string, ar: string, en: string) => lang === 'ar' ? ar : lang === 'en' ? en : fr;
  // Recording stays user-selectable everywhere; on Android it is opt-in because a parallel recorder can silence recognition.
  // Android browser/PWA cannot record and recognize at once: recording is only offered in the APK there.
  const androidBrowser = androidDevice && !capacitorAndroid;
  const [recordAudioPref, setRecordAudio] = useState(() => {
    // The reader's microphone action includes a recording without changing the standalone preference.
    if (embedded) return true;
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('hifz-record-audio') : null;
    // On iPhone the keyboard dictation needs the microphone too, so recording stays opt-in there.
    return saved === null ? (capacitorAndroid || (!androidDevice && !dictationMode)) : saved === '1';
  });
  // Android browser: recording runs in the background, started once words are followed (see startWeb).
  const recordAudio = recordAudioPref;
  const recordAudioRef = useRef(recordAudio);
  recordAudioRef.current = recordAudio;
  const toggleRecordAudio = (v: boolean) => { recordAudioRef.current = v; setRecordAudio(v); try { localStorage.setItem('hifz-record-audio', v ? '1' : '0'); } catch { /* ignore */ } };
  const clearAudio = useCallback(() => {
    recordingRequestRef.current++;
    setRecordingProcessing(false);
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null; setAudioUrl(null); audioBlobRef.current = null;
  }, []);
  const acceptRecording = async (original: Blob, extension: string) => {
    const request = ++recordingRequestRef.current;
    setRecordingProcessing(true);
    let blob = original;
    try { blob = await recordingToMp3(original); extension = 'mp3'; }
    catch {
      if (mountedRef.current && request === recordingRequestRef.current) toast.error(L('Conversion MP3 impossible : l’original est conservé pour ne pas perdre votre récitation.','تعذّر التحويل إلى MP3: حُفظ التسجيل الأصلي حتى لا تضيع تلاوتك.','MP3 conversion failed: the original recording is kept so your recitation is not lost.'));
    }
    if (!mountedRef.current || request !== recordingRequestRef.current) return;
    audioBlobRef.current = blob;
    const url = URL.createObjectURL(blob);
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = url; setAudioExt(extension); setAudioUrl(url);
    setRecordingProcessing(false);
  };
  const startAudioCapture = async () => {
    try {
      if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!wantRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const mr = new MediaRecorder(stream, { mimeType: mime });
      const chunks: Blob[] = [];
      mr.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (chunks.length && mountedRef.current) {
          void acceptRecording(new Blob(chunks, { type: mime }), mime === 'audio/mp4' ? 'm4a' : 'webm');
        }
      };
      mediaRef.current = mr; mr.start();
    } catch { /* recognition still works without the recording */ }
  };
  const stopAudioCapture = useCallback((tail = false) => {
    const recorder = mediaRef.current;
    if (!recorder || recorder.state !== 'recording') return;
    if (tail) {
      setRecordingTail(true);
      closeRecordingRef.current = finishHifzRecording(recorder, () => {
        mediaRef.current = null; closeRecordingRef.current = null; setRecordingTail(false);
      });
    } else {
      closeRecordingRef.current?.(); closeRecordingRef.current = null;
      if (recorder.state === 'recording') { try { recorder.requestData(); } catch { /* stop flushes */ } recorder.stop(); }
      mediaRef.current = null;
    }
  }, []);
  useEffect(() => { loadHifzCorpus().then(setCorpus).catch(() => setLoadError('Le texte ne peut pas être chargé. Reconnectez-vous puis réessayez.')); }, []);
  useEffect(() => { loadMedinaPages().then(setMedinaPages).catch(() => setLoadError('Les pages ne peuvent pas être chargées. Reconnectez-vous une fois puis réessayez.')); }, []);
  useEffect(() => {
    if (!detected || !corpus) return;
    const detectedSurah = Number(params.get('surah'));
    const detectedVerse = Number(params.get('verse'));
    const detectedPage = Number(params.get('page'));
    const key = `${detectedSurah}:${detectedVerse}:${detectedPage}`;
    if (appliedDetectionRef.current === key) return;
    const passage = corpus[String(detectedSurah)]?.arabic.filter(v => v.page === detectedPage && v.numberInSurah >= detectedVerse);
    if (!passage?.length) return;
    appliedDetectionRef.current = key;
    setSurah(detectedSurah); setFrom(detectedVerse); setTo(passage[passage.length - 1].numberInSurah);
    setScope('surah'); setMode('pages');
  }, [corpus, detected, params]);

  const versesCount = surahs.find((s) => s.number === surah)?.versesCount ?? 1;
  const [pageSurah, setPageSurah] = useState(0);
  const pageRangesAll = useMemo(() => scope === 'pages' && medinaPages ? hifzRangesForPages(medinaPages, pageStart, pageEnd) : [], [scope, medinaPages, pageStart, pageEnd]);
  const pageSurahs = useMemo(() => [...new Set(pageRangesAll.map(r => r.surah))], [pageRangesAll]);
  const embeddedRanges = embedded?.ranges;
  const ranges = useMemo(() => embeddedRanges ?? trackedEntry?.ranges ?? (entryId ? [] : scope === 'pages'
    ? pageRangesAll.filter(r => !pageSurah || !pageSurahs.includes(pageSurah) || r.surah === pageSurah)
    : [{ surah, from, to }]), [embeddedRanges, trackedEntry, entryId, scope, pageRangesAll, pageSurah, pageSurahs, surah, from, to]);
  const words = useMemo<Word[]>(() => {
    if (!medinaPages) return [];
    const pageRange: [number, number] | undefined = trackedEntry?.pageStart && trackedEntry.pageEnd
      ? [trackedEntry.pageStart, trackedEntry.pageEnd] : scope === 'pages' && !entryId ? [pageStart, pageEnd] : undefined;
    const shown = hifzPageWords(medinaPages, ranges, pageRange).map(word => ({ ...word, text: hafsDisplayText(word.text) }));
    // Les règles entre deux mots du même verset gardent leur couleur mot par mot.
    const sameVerse = (a: typeof shown[number], b?: typeof shown[number]) => !!b && a.surah === b.surah && a.verse === b.verse;
    return shown.map((word, index) => ({
      ...word,
      html: colorAllahName(sanitizeTajweedHtml(applyAutoTajweed(word.text, {
        before: sameVerse(word, shown[index - 1]) ? shown[index - 1].text : undefined,
        after: sameVerse(word, shown[index + 1]) ? shown[index + 1].text : undefined,
      }))),
    }));
  }, [medinaPages, ranges, scope, entryId, pageStart, pageEnd, trackedEntry]);

  const status = useMemo(
    () => alignRecitation(words.map((w) => w.text), transcript, finished),
    [words, transcript, finished],
  );
  const score = recitationScore(status);
  const bestKey = JSON.stringify(ranges);
  useEffect(() => {
    let alive = true; setBest(null);
    getHifzBest(bestKey).then(b => { if (alive) setBest(b ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [bestKey]);
  useEffect(() => {
    const url = best?.audio ? URL.createObjectURL(best.audio) : null;
    setBestUrl(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [best]);
  // Keep the best attempt (score + recording) once the recording tail has been flushed.
  useEffect(() => {
    if (!finished || listening || recordingTail || recordingProcessing || bestSavedRef.current) return;
    bestSavedRef.current = true;
    const audio = audioBlobRef.current ?? undefined;
    if (!isBetterAttempt(best ?? undefined, score, !!audio)) return;
    const rec: HifzBest = { key: bestKey, score, date: new Date().toISOString(), audio,
      correct: status.filter(s => s === 'ok' || s === 'approx').length, wrong: status.filter(s => s === 'wrong').length, missed: status.filter(s => s === 'missed').length };
    putHifzBest(rec).then(() => { setBest(rec); toast.success(L('Nouveau meilleur résultat enregistré','تم حفظ أفضل نتيجة جديدة','New best result saved')); }).catch(() => undefined);
  }, [finished, listening, recordingTail, recordingProcessing, audioUrl, best, score, status, bestKey]);

  useEffect(() => {
    if (!audioUrl || listening || recordingTail || endMenuShownRef.current === audioUrl) return;
    endMenuShownRef.current = audioUrl; setEndMenuOpen(true);
  }, [audioUrl, listening, recordingTail]);
  useEffect(() => { if (!audioUrl) setEndMenuOpen(false); }, [audioUrl]);

  const reset = () => { bestSavedRef.current = false; clearAudio(); finalRef.current = ''; setTranscript(''); setFinished(false); setSelected(null); setReviewSaved(false); setSpeechError(''); };
  const canKeepResult = finished && !!transcript.trim() && !listening && !recordingTail && !recordingProcessing;
  const saveResult = () => {
    if (!canKeepResult || reviewSaved) return;
    const matching = trackedEntry ?? plan.entries.find(e => JSON.stringify(e.ranges) === JSON.stringify(ranges));
    const saved = matching ? plan.review(matching.id, scoreToGrade(score), score) : (() => {
      const label = scope === 'pages' ? `Pages ${pageStart}–${pageEnd}` : `${surahs.find(s => s.number === surah)?.name} · versets ${from}–${to}`;
      const entry = createHifzEntry(label, ranges, scope, 'learning');
      if (scope === 'pages') { entry.pageStart = pageStart; entry.pageEnd = pageEnd; }
      // Save the new passage and its first review atomically.
      return plan.save(reviewHifzEntry(entry, scoreToGrade(score), score));
    })();
    if (saved) { setReviewSaved(true); toast.success('Résultat enregistré dans votre programme'); }
  };

  const stop = useCallback(() => {
    clearTimeout(fallbackTimerRef.current);
    if (dictationMode) {
      setListening(false);
      if (transcript.trim()) setFinished(true);
      else setSpeechError(L('Aucun mot dicté : le résultat n’est pas évalué. Appuyez sur le micro du clavier puis récitez.','لم يُمْلَ أي كلمة: لم يقيَّم الاختبار. اضغط ميكروفون لوحة المفاتيح ثم اتلُ.','No dictated word: the result is not scored. Tap the keyboard microphone and recite.'));
      return;
    }
    wantRef.current = false;
    sessionRef.current += 1;
    void nativeStopRef.current?.().catch(() => undefined);
    nativeStopRef.current = null;
    recRef.current?.stop();
    stopAudioCapture(true);
    if (nativeRecordRef.current) {
      nativeRecordRef.current = false;
      setRecordingTail(true);
      // Keep the 1.5 s tail so the last word is not cut, then collect the shared recording.
      setTimeout(() => {
        void finishNativeHifzRecording().then(async blob => {
          if (!blob || !mountedRef.current) return;
          await acceptRecording(blob, 'wav');
        }).catch(() => undefined).finally(() => { if (mountedRef.current) setRecordingTail(false); });
      }, 1500);
    }
    setListening(false);
    if (transcript.trim()) setFinished(true);
    else { setFinished(false); setSpeechError(L('Aucun mot reconnu : le résultat n’est pas évalué. Vérifiez l’autorisation du microphone et le moteur vocal arabe.','لم تُتعرَّف أي كلمة: لم يُقيَّم الاختبار. تحقق من إذن الميكروفون ومحرك التعرف العربي.','No word recognized: the result is not scored. Check the microphone permission and the Arabic speech engine.') + (androidDevice && mediaRef.current ? ' ' + L('Sur Android, désactivez « Enregistrer ma récitation » pour libérer le microphone.','على أندرويد، أوقف «تسجيل تلاوتي» لتحرير الميكروفون.','On Android, turn off “Record my recitation” to free the microphone.') : '')); }
  }, [stopAudioCapture, transcript, dictationMode]);

  const start = async () => {
    if (!speechAvailable || starting || recordingTail || recordingProcessing || !words.length) return;
    reset();
    setSpeechError('');
    // iPhone / iPad: the keyboard dictation field below takes the recitation.
    if (dictationMode) { setListening(true); return; }
    if (nativeAndroid) {
      await startNative(recordAudio);
      return;
    }
    if (capacitorAndroid && recordAudio && await nativeSharedRecordingAvailable()) {
      await startNative(true);
      return;
    }
    startWeb();
  };

  const verseThemes = useHafsVerseThemes(true);
  const startRef = useRef(start);
  startRef.current = start;
  // After an audio detection, open the page and continue tracking automatically (detector mic released first).
  const [autoStart, setAutoStart] = useState(!!embedded);
  useEffect(() => {
    if (!autoStart || !words.length || listening || starting) return;
    const timer = setTimeout(() => { setAutoStart(false); void startRef.current(); }, 500);
    return () => clearTimeout(timer);
  }, [autoStart, words, listening, starting]);

  const startNative = async (record = false) => {
    {
      const session = ++sessionRef.current;
      setStarting(true);
      wantRef.current = true;
      try {
        const stopNative = await startNativeHifzSpeech(text => {
          if (sessionRef.current === session) setTranscript(text);
        }, message => {
          if (sessionRef.current !== session) return;
          wantRef.current = false;
          setListening(false);
          setSpeechError(message);
        }, undefined, { record, onRecordingDropped: () => {
          if (sessionRef.current !== session) return;
          setSpeechError(L('Le suivi des mots continue avec le micro du téléphone et l’enregistrement se poursuit en arrière-plan quand le téléphone le permet. Pour un fonctionnement garanti hors ligne, téléchargez l’arabe dans Paramètres Android › Google › Reconnaissance vocale › Langues hors ligne.',
            'يستمر تتبع الكلمات بميكروفون الهاتف ويتواصل التسجيل في الخلفية متى سمح الهاتف بذلك. للتسجيل والتتبع كاملين، خاصة دون إنترنت، نزّل العربية من إعدادات أندرويد › Google › التعرف على الكلام › اللغات دون اتصال.',
            'Word tracking continues with the phone microphone and recording continues in the background when the phone allows it. To record and follow fully, especially offline, download Arabic in Android Settings › Google › Speech recognition › Offline languages.'));
        } });
        if (record) nativeRecordRef.current = true;
        if (sessionRef.current !== session) { await stopNative(); return; }
        nativeStopRef.current = stopNative;
        setListening(wantRef.current);
      } catch (error) {
        if (sessionRef.current === session) {
          wantRef.current = false;
          setSpeechError(error instanceof Error ? error.message : 'Impossible d’accéder au microphone Android.');
        }
      } finally { if (sessionRef.current === session) setStarting(false); }
    }
  };

  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const startWeb = () => {
    if (!SpeechRecognitionCtor) return;
    let heard = false;
    const switchToNative = () => {
      clearTimeout(fallbackTimerRef.current);
      if (!capacitorAndroid || heard || !wantRef.current || recRef.current !== rec) return;
      recRef.current = null;
      rec.onend = null; rec.onerror = null; rec.onresult = null; rec.onaudiostart = null;
      try { rec.abort(); } catch { /* ignore */ }
      // Release any browser recorder first: it would keep the microphone from Android's recognizer.
      stopAudioCapture(false);
      void startNative();
    };
    const rec = new SpeechRecognitionCtor();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    // Android browser: start the background recorder only after the first words are followed, then
    // stop it (keeping its audio) if the words stop arriving, because tracking wins over recording.
    // Same in the APK when the phone cannot share one capture (Android below 13): an upfront recorder
    // silenced the recognizer and the words never appeared.
    const backgroundRecording = androidDevice && recordAudioRef.current;
    let lastResult = Date.now();
    // The first words were missing from every recording: open the recorder as soon as the recognizer
    // itself has the microphone (audiostart) instead of waiting for the first followed words. If no word
    // follows, the recorder is released and the old order (recorder after the first words) takes over.
    let earlyTimer: ReturnType<typeof setTimeout> | undefined;
    let earlyReleasedAt = 0;
    const earlyBlocked = () => { try { return localStorage.getItem(EARLY_RECORDER_BLOCKED_KEY) === '1'; } catch { return false; } };
    rec.onaudiostart = () => {
      if (!backgroundRecording || heard || earlyTimer !== undefined || earlyReleasedAt || mediaRef.current || earlyBlocked()) return;
      void startAudioCapture();
      earlyTimer = setTimeout(() => {
        if (heard || !wantRef.current || recRef.current !== rec) return;
        earlyReleasedAt = Date.now();
        stopAudioCapture(false);
        try { rec.abort(); } catch { /* onend restarts recognition */ }
      }, 6000);
    };
    rec.onresult = (e: any) => {
      lastResult = Date.now();
      if (backgroundRecording && !heard) {
        clearTimeout(earlyTimer);
        // Words arrive right after the early recorder was released: on this phone it was holding the microphone.
        if (earlyReleasedAt && Date.now() - earlyReleasedAt < 3000) { try { localStorage.setItem(EARLY_RECORDER_BLOCKED_KEY, '1'); } catch { /* ignore */ } }
        if (!mediaRef.current && (earlyTimer === undefined || earlyReleasedAt)) void startAudioCapture();
        const watchdog = setInterval(() => {
          if (!wantRef.current || recRef.current !== rec || !mediaRef.current) { clearInterval(watchdog); return; }
          if (Date.now() - lastResult > 5000) {
            clearInterval(watchdog);
            stopAudioCapture(false);
            try { rec.abort(); } catch { /* onend restarts recognition */ }
            setSpeechError(L('Ce téléphone ne permet pas d’enregistrer en même temps : le suivi des mots continue, la réécoute garde le début.','هذا الهاتف لا يسمح بالتسجيل في الوقت نفسه: يستمر تتبع الكلمات ويحتفظ التسجيل بالبداية.','This phone cannot record at the same time: word tracking continues, the recording keeps the beginning.'));
          }
        }, 1000);
      }
      heard = true; clearTimeout(fallbackTimerRef.current);
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += ' ' + r[0].transcript;
        else interim += ' ' + r[0].transcript;
      }
      setTranscript(finalRef.current + interim);
    };
    // Browsers end sessions after silence; restart while the user is still reciting.
    rec.onend = () => { if (wantRef.current) { try { rec.start(); } catch { /* ignore */ } } };
    // Only a refused permission ends the session: transient errors (such as 'audio-capture' while the
    // recorder opens the microphone on phones) are retried by onend, as in the version that worked.
    rec.onerror = (e: any) => {
      if (capacitorAndroid && !heard && ['not-allowed', 'service-not-allowed', 'network', 'audio-capture', 'language-not-supported'].includes(e.error)) { switchToNative(); return; }
      if (e.error === 'not-allowed') {
        wantRef.current = false; setListening(false); stopAudioCapture();
        setSpeechError('Autorisez le microphone pour utiliser le contrôle vocal.');
      }
    };
    recRef.current = rec;
    wantRef.current = true;
    try { rec.start(); } catch { wantRef.current = false; setSpeechError('Le microphone n’a pas pu démarrer. Réessayez.'); return; }
    if (recordAudioRef.current && !backgroundRecording) void startAudioCapture();
    setListening(true);
    // No word after a few seconds inside the APK: the WebView recognizer is silent, use Android's own service.
    if (capacitorAndroid) fallbackTimerRef.current = setTimeout(switchToNative, 6000);
    // Android browser: the recorder keeps the microphone, so an engine that hears nothing means the
    // recorder has to be released before the words can be followed again.
    if (!backgroundRecording && shouldReleaseRecordingForTracking({ capacitorAndroid, androidBrowser: androidDevice, recordAudio: recordAudioRef.current, heard: false })) {
      fallbackTimerRef.current = setTimeout(() => {
        if (heard || !wantRef.current || recRef.current !== rec) return;
        stopAudioCapture(false);
        toggleRecordAudio(false);
        recRef.current = null;
        rec.onend = null; rec.onerror = null; rec.onresult = null; rec.onaudiostart = null;
        try { rec.abort(); } catch { /* ignore */ }
        setSpeechError(L('L’enregistrement a été coupé pour libérer le microphone : le suivi des mots reprend. Pour enregistrer et suivre à la fois, utilisez l’application APK.','قطع التسجيل لتحرير الميكروفون: يستأنف تتبُّع الكلمات. وللتسجيل والتتبُّع معًا استعمل تطبيق APK.','Recording was cut to free the microphone: word tracking resumes. To record and follow at once, use the APK.'));
        setTimeout(() => { if (wantRef.current) startWeb(); }, 600);
      }, 4500);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
    mountedRef.current = false;
    clearTimeout(fallbackTimerRef.current);
    sessionRef.current += 1; wantRef.current = false; recRef.current?.abort?.(); stopAudioCapture();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null;
    void nativeStopRef.current?.().catch(() => undefined);
    if (nativeRecordRef.current) { nativeRecordRef.current = false; void finishNativeHifzRecording().catch(() => undefined); }
    };
  }, [stopAudioCapture]);
  useEffect(() => {
    if (listening && status.length && status[status.length - 1] !== 'pending') stop();
  }, [status, listening, stop]);

  const revealed = (i: number) => finished || status[i] !== 'pending';
  const errors = words.map((w, i) => ({ w, s: status[i] })).filter((x) => finished && (x.s === 'missed' || x.s === 'wrong'));

  // Thematic pastel appears progressively on recited words (documented passages only).
  const themeBg = (w: Word) => {
    const id = verseThemes?.[`${w.surah}:${w.verse}`];
    // Same theme resolution and paper opacity as the reading Mushaf.
    const theme = id ? getThemeById(id) ?? null : getPrimaryThemeForVerse(w.surah, w.verse).theme;
    return theme ? `hsl(${theme.bgHsl} / 0.7)` : undefined;
  };
  const renderWord = (w: Word, i: number) => (
    <span key={i} className="hifz-word-run inline" style={revealed(i) ? { backgroundColor: themeBg(w) } : undefined}>
      <Button variant="ghost"
        type="button"
        onClick={() => finished && setSelected(i)}
        className={cn('hifz-word transition-opacity duration-300', !revealed(i) && 'hifz-pending', finished && STATUS_CLASS[status[i]])}
        aria-label={revealed(i) ? w.text : 'mot masqué'}
        dangerouslySetInnerHTML={{ __html: w.html }}
      />
      {w.endOfVerse && <span className={cn('hifz-end mx-0.5 text-primary', !finished && !words.some((word, j) => word.surah === w.surah && word.verse === w.verse && status[j] !== 'pending') && 'invisible')}>﴿{w.verse}﴾</span>}
    </span>
  );

  const groups = useMemo(() => {
    const key = (w: Word) => (mode === 'pages' ? String(w.page) : `${w.surah}:${w.verse}`);
    const out: { key: string; items: { w: Word; i: number }[] }[] = [];
    words.forEach((w, i) => {
      const k = key(w);
      if (!out.length || out[out.length - 1].key !== k) out.push({ key: k, items: [] });
      out[out.length - 1].items.push({ w, i });
    });
    return out;
  }, [words, mode]);

  const pageRefs = useRef(new Map<string, HTMLDivElement>());
  const activeGroup = activeHifzGroup(groups, status);
  useEffect(() => {
    if (!listening || mode !== 'pages' || !activeGroup) return;
    pageRefs.current.get(activeGroup)?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [activeGroup, listening, mode]);

  const select = 'h-10 rounded-md border border-input bg-background px-2 text-sm';
  const playbackRef = useRef<HTMLAudioElement | null>(null);
  const [playingBack, setPlayingBack] = useState(false);
  // From the reader: keeping marks every verse of the passage in the Mushaf and stores the recording for replay.
  const keepEmbedded = async (recording?: Blob) => {
    if (!embedded || !canKeepResult) return;
    try {
      await saveHifzKept({ key: bestKey, ranges, score, date: new Date().toISOString(), audio: recording ?? audioBlobRef.current ?? undefined });
      toast.success(L('Récitation conservée : les versets sont marqués.','حُفظت التلاوة ووُسمت الآيات.','Recitation kept: the verses are marked.'));
      embedded.onClose();
    } catch { toast.error(L('Conservation impossible sur cet appareil.','تعذّر الحفظ على هذا الجهاز.','Could not keep it on this device.')); }
  };

  return (
    <div className={embedded ? 'fixed inset-0 z-[130] overflow-y-auto bg-background pb-32' : 'min-h-screen bg-background pb-32'} role={embedded ? 'dialog' : undefined} aria-label={embedded ? L('Mémorisation du passage','حفظ المقطع','Passage memorization') : undefined}>
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-background px-3 py-2">
        {embedded
          ? <Button variant="ghost" size="icon" aria-label={L('Fermer','إغلاق','Close')} onClick={embedded.onClose}><ArrowLeft /></Button>
          : <Button asChild variant="ghost" size="icon"><Link to="/index" aria-label="Retour"><ArrowLeft /></Link></Button>}
        <h1 className="min-w-0 break-words text-base font-semibold">{L('Mémorisation','الحفظ والمراجعة','Memorization')}{embedded && <span className="font-normal text-muted-foreground"> · {embedded.label}</span>}</h1>
      </header>

      <section className="mx-auto max-w-3xl space-y-3 p-3">
        <Tabs className={embedded ? 'hidden' : undefined} value={tab} onValueChange={value => { if (listening) return; const next = new URLSearchParams(params); if (value === 'plan') next.set('tab', 'plan'); else next.delete('tab'); setParams(next); }}>
          <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="control" disabled={listening}>{L('Contrôle','اختبار','Check')}</TabsTrigger><TabsTrigger value="plan" disabled={listening}>{L('Suivi & révision','المتابعة والمراجعة','Tracking & review')}</TabsTrigger></TabsList>
        </Tabs>
        {tab === 'plan' ? <HifzPlanDashboard /> : <>
        <div className={listening || embedded ? 'hidden' : 'space-y-3'}>
        <RecitationDetector disabled={listening || starting || recordingTail} onDetected={location => {
          reset(); setScope('surah'); setMode('pages'); setSurah(location.surah); setFrom(location.verse);
          setTo(corpus?.[String(location.surah)]?.arabic.filter(v => v.page === location.page).at(-1)?.numberInSurah ?? location.verse);
          setPageStart(location.page); setPageEnd(location.page);
          const next = new URLSearchParams(params); next.delete('entry'); next.delete('pageStart'); next.delete('pageEnd');
          next.set('surah', String(location.surah)); next.set('page', String(location.page)); next.set('verse', String(location.verse)); next.set('detected', '1'); setParams(next); setAutoStart(true);
        }} />
        {entryId && !trackedEntry && plan.ready && <p role="alert" className="text-sm text-destructive">Ce passage n’est pas disponible sur cet appareil ou ce compte.</p>}
        {trackedEntry && <p className="border-l-2 border-primary py-2 pl-3 font-semibold">{trackedEntry.label} <span className="text-sm font-normal text-muted-foreground">· {trackedEntry.ranges.length} sourate(s)</span></p>}
        {!entryId && <>
        <Tabs value={scope} onValueChange={value => { setScope(value as 'surah' | 'pages'); reset(); }}>
          <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="surah" disabled={listening || starting}>{L('Plage de versets','مجال الآيات','Verse range')}</TabsTrigger><TabsTrigger value="pages" disabled={listening || starting}>{L('Plage de pages','مجال الصفحات','Page range')}</TabsTrigger></TabsList>
        </Tabs>
        {scope === 'pages' ? <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col text-xs">De la page<Input aria-label="De la page" type="number" min={1} max={604} value={pageStart} disabled={listening || starting} onChange={e => { const n = Number(e.target.value); setPageStart(n); if (pageEnd < n) setPageEnd(n); reset(); }} /></label>
          <label className="flex flex-col text-xs">À la page<Input aria-label="À la page" type="number" min={pageStart} max={604} value={pageEnd} disabled={listening || starting} onChange={e => { setPageEnd(Number(e.target.value)); reset(); }} /></label>
          {pageSurahs.length > 1 && <label className="col-span-2 flex flex-col text-xs">{L('Sourate','السورة','Surah')}
            <select aria-label={L('Sourate de la page','سورة الصفحة','Surah on page')} className={select} value={pageSurahs.includes(pageSurah) ? pageSurah : 0} disabled={listening || starting} onChange={e => { setPageSurah(Number(e.target.value)); reset(); }}>
              <option value={0}>{L('Toutes les sourates de la page','كل سور الصفحة','All surahs on the page')}</option>
              {pageSurahs.map(n => { const s = surahs.find(x => x.number === n); return <option key={n} value={n}>{n}. {s?.name} — {s?.nameArabic}</option>; })}
            </select>
          </label>}
          {corpus && !ranges.length && <p role="alert" className="col-span-2 text-sm text-destructive">Choisissez des pages entre 1 et 604, dans l’ordre.</p>}
        </div> : <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="col-span-2 flex flex-col text-xs">Sourate
            <select className={select} value={surah} disabled={listening} onChange={(e) => {
              const n = Number(e.target.value); setSurah(n); setFrom(1);
              setTo(surahs.find((s) => s.number === n)?.versesCount ?? 1); reset();
            }}>
              {surahs.map((s) => <option key={s.number} value={s.number}>{s.number}. {s.name} — {s.nameArabic}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-xs">{L('Verset de début','آية البداية','Start verse')}
            <select className={select} value={from} disabled={listening} onChange={(e) => { const v = Number(e.target.value); setFrom(v); if (to < v) setTo(v); reset(); }}>
              {Array.from({ length: versesCount }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-xs">{L('Verset de fin','آية النهاية','End verse')}
            <select className={select} value={to} disabled={listening} onChange={(e) => { const v = Number(e.target.value); setTo(v); if (from > v) setFrom(v); reset(); }}>
              {Array.from({ length: versesCount }, (_, i) => <option key={i} value={i + 1} disabled={i + 1 < from}>{i + 1}</option>)}
            </select>
          </label>
        </div>}
        </>}
        <div className="flex gap-2">
          <Button variant={mode === 'pages' ? 'default' : 'outline'} size="sm" onClick={() => setMode('pages')}>Pages</Button>
          <Button variant={mode === 'verses' ? 'default' : 'outline'} size="sm" onClick={() => setMode('verses')}>Versets</Button>
        </div>

        </div>

        {!speechAvailable && (
          <p className="rounded-md bg-destructive/10 p-3 text-sm">La reconnaissance vocale n'est pas disponible sur cet appareil. Utilisez Chrome sur Android ou ordinateur.</p>
        )}
        {speechError && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm">{speechError}</p>}
        {dictationMode && (
          <div className="rounded-lg border border-border bg-card p-3">
            <p className="mb-2 text-sm font-semibold">{L('Saisie par diction (iPhone / iPad)','الإدخال بالإملاء (آيفون / آيباد)','Dictation input (iPhone / iPad)')}</p>
            <DictationField value={transcript} onChange={setTranscript} autoFocus={listening} />
          </div>
        )}
        {androidBrowser && listening && recordAudio && <p role="status" className="text-xs text-muted-foreground">{L('Enregistrement en cours : si les mots n’apparaissent pas, arrêtez et désactivez l’enregistrement.','التسجيل جارٍ: إن لم تظهر الكلمات فأوقف التسجيل.','Recording: if words do not appear, stop and turn recording off.')}</p>}

        {finished && !embedded && (
          <div className="rounded-lg border border-border bg-card p-4 text-center">
            <p className="text-4xl font-bold text-primary">{score}%</p>
            <p className="text-sm text-muted-foreground">{L('de justesse','نسبة الصواب','accuracy')} · {status.filter((s) => s === 'ok' || s === 'approx').length} {L('justes','صحيحة','correct')}, {status.filter((s) => s === 'wrong').length} {L('erronés','خاطئة','wrong')}, {status.filter((s) => s === 'missed').length} {L('oubliés','منسية','missed')}</p>
            <p className="mt-2 text-xs text-muted-foreground">Estimation de reconnaissance vocale, à confirmer : elle ne mesure pas la qualité du Tajweed.</p>
            {!embedded && <Button className="mt-3" onClick={saveResult} disabled={reviewSaved || !plan.ready}>{reviewSaved ? L('Révision enregistrée','تم حفظ المراجعة','Review saved') : L('Enregistrer la révision','حفظ المراجعة','Save review')}</Button>}
          </div>
        )}

        {!listening && !starting && !embedded && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
            <div>
              <p className="text-sm font-semibold">{L('Enregistrer ma récitation pour la réécouter','تسجيل تلاوتي للاستماع إليها','Record my recitation to listen back')}</p>
              {androidBrowser && <p className="text-xs text-muted-foreground">{L('Sur Android, l’enregistrement démarre en arrière-plan dès que le microphone écoute.','على أندرويد يبدأ التسجيل في الخلفية بمجرد أن يبدأ الميكروفون بالاستماع.','On Android, recording starts in the background as soon as the microphone is listening.')}</p>}
              {dictationMode && <p className="text-xs text-muted-foreground">{L('Sur iPhone, la diction utilise le micro du clavier : désactivez l’enregistrement si les mots n’apparaissent pas.','على الآيفون يستخدم الإملاء ميكروفون لوحة المفاتيح: أوقف التسجيل إن لم تظهر الكلمات.','On iPhone, dictation uses the keyboard microphone: turn recording off if words do not appear.')}</p>}
            </div>
            <Switch checked={recordAudio} onCheckedChange={toggleRecordAudio} aria-label={L('Enregistrer ma récitation','تسجيل تلاوتي','Record my recitation')} />
          </div>
        )}

        {best && !listening && !embedded && (
          <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 space-y-2">
            <p className="text-sm font-semibold">{L('Meilleur résultat','أفضل نتيجة','Best result')} : <span className="text-primary">{best.score}%</span> · {best.correct} {L('justes','صحيحة','correct')}, {best.wrong} {L('erronés','خاطئة','wrong')}, {best.missed} {L('oubliés','منسية','missed')} · {new Date(best.date).toLocaleDateString(lang === 'ar' ? 'ar' : lang === 'en' ? 'en' : 'fr')}</p>
            {bestUrl && <>
              <p className="text-xs text-muted-foreground">{L('Écouter ma meilleure récitation','الاستماع إلى أفضل تلاوة لي','Listen to my best recitation')}</p>
              <RecordingEffectsPlayer src={bestUrl} filename={`meilleure-recitation-${surah}.mp3`} />
              <Button size="sm" variant="outline" className="gap-2" onClick={() => { void deleteHifzBestAudio(best.key).then(() => setBest({ ...best, audio: undefined })); }}><Trash2 className="h-4 w-4" /> {L('Supprimer l’audio','حذف التسجيل','Delete audio')}</Button>
            </>}
          </div>
        )}

        {audioUrl && !listening && !recordingTail && !embedded && (
          <div className="rounded-lg border border-border bg-card p-3 space-y-2">
            <p className="text-sm font-semibold">{L('Réécouter votre récitation','استمع لتلاوتك','Listen to your recitation')}</p>
            <RecordingEffectsPlayer src={audioUrl} filename={`controle-hifz-sourate-${surah}-${from}-${to}.${audioExt}`} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => { clearAudio(); toast.success(L('Enregistrement effacé','تم حذف التسجيل','Recording deleted')); }} className="gap-2"><Trash2 className="h-4 w-4" /> {L('Effacer','حذف','Delete')}</Button>
            </div>
          </div>
        )}

        <Dialog open={endMenuOpen && !!audioUrl && !listening && !recordingTail} onOpenChange={setEndMenuOpen}>
          <DialogContent className="z-[140] max-h-[85dvh] max-w-sm overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{L('Fin de la récitation','انتهت التلاوة','Recitation finished')}</DialogTitle>
              <DialogDescription>{finished ? `${score}% ${L('de justesse','نسبة الصواب','accuracy')} · ` : ''}{L('Écoutez votre enregistrement, choisissez un effet, puis conservez-le ou supprimez-le.','استمع إلى تسجيلك واختر تأثيرًا، ثم احفظه أو احذفه.','Listen to your recording, choose an effect, then keep or delete it.')}</DialogDescription>
            </DialogHeader>
            {embedded && !finished && <p role="status" className="text-sm text-muted-foreground">{L('Aucun mot reconnu : le passage n’est pas évalué et ne peut pas être marqué comme mémorisé.','لم تُتعرّف أي كلمة: لم يُقيّم المقطع ولا يمكن وسمه كمحفوظ.','No words recognized: this passage is unscored and cannot be marked as memorized.')}</p>}
            {audioUrl && <RecordingEffectsPlayer src={audioUrl} filename={`controle-hifz-sourate-${surah}-${from}-${to}.${audioExt}`} onKeep={embedded ? keepEmbedded : () => setEndMenuOpen(false)} download={!embedded} keepDisabled={!!embedded && !canKeepResult} />}
            <DialogFooter className="flex-row flex-wrap justify-center gap-2 sm:justify-center">
              <Button variant="destructive" onClick={() => { clearAudio(); setEndMenuOpen(false); toast.success(L('Enregistrement effacé','تم حذف التسجيل','Recording deleted')); }} className="gap-2"><Trash2 className="h-4 w-4" /> {L('Supprimer','حذف','Delete')}</Button>
              <Button variant="outline" onClick={() => setEndMenuOpen(false)}>{L('Fermer','إغلاق','Close')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p> : !corpus || !medinaPages ? <Loader2 className="mx-auto animate-spin" /> : (
          <div dir="rtl" className="space-y-4">
            {groups.filter(g => !listening || mode !== 'pages' || g.key === activeGroup).map((g) => (
              <div key={`${mode}-${g.key}`} data-hifz-page={mode === 'pages' ? g.key : undefined} ref={node => { if (node) pageRefs.current.set(g.key, node); else pageRefs.current.delete(g.key); }} className="scroll-mt-28">
                {mode === 'pages' ? <HifzMushafPage page={Number(g.key)} items={g.items} renderWord={renderWord} />
                  : <p className="quran-text font-mushaf-hafs border-b border-border py-2 text-2xl leading-[1.9]">{g.items.map(({ w, i }) => renderWord(w, i))}</p>}
              </div>
            ))}
          </div>
        )}

        {selected !== null && (
          <div className="rounded-md border border-border bg-card p-3 text-sm">
            Sourate {words[selected].surah}, verset {words[selected].verse} — mot attendu : <span className="font-mushaf-hafs text-xl" dir="rtl">{words[selected].text}</span>
            {' '}· {status[selected] === 'ok' ? 'juste' : status[selected] === 'approx' ? 'juste' : status[selected] === 'wrong' ? 'mot erroné' : 'oublié ou non reconnu'}
          </div>
        )}

        {errors.length > 0 && (
          <div className="rounded-md border border-border bg-card p-3 text-sm">
            <p className="mb-1 font-semibold">Erreurs ({errors.length})</p>
            <ul className="space-y-1">
              {errors.map(({ w, s }, k) => (
                <li key={k}>Sourate {w.surah}, verset {w.verse} : <span dir="rtl" className="font-mushaf-hafs text-lg">{w.text}</span> — {s === 'missed' ? 'oublié' : 'mot erroné'}</li>
              ))}
            </ul>
          </div>
        )}
        </>}
      </section>

      {embedded && <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {finished && <p role="status" className="mb-2 text-center text-sm font-semibold text-primary">{score}% {L('de justesse','نسبة الصواب','accuracy')} · {status.filter(s => s === 'ok' || s === 'approx').length}/{words.length}</p>}
        {listening && <p role="status" className="mb-2 flex items-center justify-center gap-2 text-center font-semibold text-primary"><Mic className="h-4 w-4 animate-pulse text-destructive" />{score}% · {status.filter(s => s !== 'pending').length}/{words.length}</p>}
        {recordingTail && <p role="status" className="mb-2 text-center text-sm text-muted-foreground">{L('Fin de l’enregistrement…','جارٍ إنهاء التسجيل…','Finishing the recording…')}</p>}
        {recordingProcessing && <p role="status" className="mb-2 text-center text-sm text-muted-foreground">{L('Préparation du MP3…','جارٍ إعداد MP3…','Preparing MP3…')}</p>}
        {audioUrl && <audio ref={playbackRef} src={audioUrl} className="hidden" onPlay={() => setPlayingBack(true)} onPause={() => setPlayingBack(false)} onEnded={() => setPlayingBack(false)} />}
        <div className="flex items-center justify-center gap-4">
          {listening ? (
            <Button variant="destructive" size="icon" className="h-12 w-12 rounded-full" onClick={stop} aria-label={L('Terminer','إنهاء','Finish')} title={L('Terminer','إنهاء','Finish')}><Square /></Button>
          ) : <>
            <Button variant="outline" size="icon" className="h-12 w-12 rounded-full" onClick={() => { clearAudio(); embedded.onClose(); }} aria-label={L('Effacer et fermer','حذف وإغلاق','Delete and close')} title={L('Effacer','حذف','Delete')}><X /></Button>
            <Button variant="outline" size="icon" className="h-12 w-12 rounded-full" onClick={start} disabled={!speechAvailable || !words.length || starting || recordingTail || recordingProcessing}
              aria-label={finished || audioUrl ? L('Recommencer','إعادة','Start again') : L('Commencer','بدء','Start')} title={finished || audioUrl ? L('Recommencer','إعادة','Start again') : L('Commencer','بدء','Start')}>
              {starting ? <Loader2 className="animate-spin" /> : finished || audioUrl ? <RotateCcw /> : <Mic />}
            </Button>
            <Button size="icon" className="h-12 w-12 rounded-full" onClick={() => { if (audioUrl) setEndMenuOpen(true); else void keepEmbedded(); }} disabled={!canKeepResult} aria-label={L('Conserver','حفظ','Keep')} title={L('Conserver','حفظ','Keep')}><Save /></Button>
            <Button variant="outline" className="h-12 gap-0.5 rounded-full px-3" onClick={() => { const a = playbackRef.current; if (!a) return; if (a.paused) void a.play().catch(() => undefined); else a.pause(); }} disabled={!audioUrl || recordingTail || recordingProcessing}
              aria-label={playingBack ? L('Arrêter l’écoute','إيقاف الاستماع','Stop listening') : L('Écouter l’enregistrement','الاستماع إلى التسجيل','Listen to the recording')} title={L('Écouter','استماع','Listen')}>
              <Volume2 />{playingBack ? <Pause className="!h-3 !w-3" /> : <Play className="!h-3 !w-3" />}
            </Button>
          </>}
        </div>
      </div>}

      {tab === 'control' && !embedded && <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap justify-center gap-3 border-t border-border bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {listening && <p role="status" className="w-full text-center font-semibold text-primary">{score}% de justesse · {status.filter(s => s !== 'pending').length}/{words.length} mots</p>}
        {recordingTail && <p role="status" className="w-full text-center text-sm text-muted-foreground">Fin de l’enregistrement…</p>}
        {recordingProcessing && <p role="status" className="w-full text-center text-sm text-muted-foreground">{L('Préparation du MP3…','جارٍ إعداد MP3…','Preparing MP3…')}</p>}
        {listening ? (
          <Button variant="destructive" onClick={stop} className="h-11 gap-2 px-3"><Square /> Terminer</Button>
        ) : (
          <Button onClick={start} disabled={!speechAvailable || !words.length || starting || recordingTail || recordingProcessing} className="h-11 gap-2 px-3">{starting ? <Loader2 className="animate-spin" /> : <Mic />} Commencer</Button>
        )}
        <Button variant="outline" onClick={reset} disabled={listening || starting || recordingTail || recordingProcessing} className="h-11 gap-2 px-3"><RotateCcw /> Recommencer</Button>
      </div>}
    </div>
  );
};

export default HifzControl;
