import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { Download, Check, Loader2, Wifi, BookOpen, FileText, Trash2 } from 'lucide-react';
import { Switch } from './ui/switch';
import { isOnlineOnlyAudio, setOnlineOnlyAudio } from '@/lib/offlineAudioStore';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Progress } from './ui/progress';
import { useAudioCache, isSurahCached, getCachedSurahCount, clearAudioCache } from '@/hooks/useAudioCache';
import { useTafsirCache, isTafsirSurahCached, getCachedTafsirSurahCount } from '@/hooks/useTafsirCache';
import { useTextCache, isTextSurahCached, getCachedTextSurahCount } from '@/hooks/useTextCache';
import { RECITERS, ReciterId } from '@/hooks/useQuranAudio';
import { surahs } from '@/data/surahs';
import { toast } from 'sonner';
import { ScrollArea } from './ui/scroll-area';

const DOWNLOADABLE_RECITERS: { id: ReciterId; label: string }[] = [
  { id: 'husary', label: '🟢 Al-Husary (Hafs)' },
  { id: 'maher', label: '🟢 Maher Al-Muaiqly (Hafs)' },
  { id: 'raad', label: '🟢 Raad Al Kourdy (Hafs)' },
  { id: 'husaryWarshPerVerse', label: '🟠 Al-Husary (Warsh)' },
  { id: 'yassinWarsh', label: '🟠 Yassen Al-Jazairi (Warsh)' },
  { id: 'husaryQalunPerVerse', label: '🟣 Al-Husary (Qalun)' },
  { id: 'hudhaifiQalun', label: '🟣 Ali Al-Hudhaifi (Qalun)' },
];

type DownloadTab = 'audio' | 'text' | 'tafsir';

export const AudioCacheSettings = () => {
  const t = useT();
  const { downloadSurahAudio, downloadAllSurahs, isDownloading: isAudioDownloading, downloadingSurah: audioDownloadingSurah, downloadingReciter, progress: audioProgress } = useAudioCache();
  const { downloadSurahTafsir, downloadAllTafsir, isDownloading: isTafsirDownloading, downloadingSurah: tafsirDownloadingSurah, progress: tafsirProgress } = useTafsirCache();
  const { downloadSurahText, downloadAllText, isDownloading: isTextDownloading, downloadingSurah: textDownloadingSurah, progress: textProgress } = useTextCache();

  const [selectedReciter, setSelectedReciter] = useState<ReciterId | 'all'>('husary');
  const [showSurahList, setShowSurahList] = useState(false);
  const [activeTab, setActiveTab] = useState<DownloadTab>('audio');
  const [onlineOnly, setOnlineOnly] = useState(isOnlineOnlyAudio);
  const [, refresh] = useState(0);
  const lbl = (fr: string, ar: string, en: string) => (t.lang === 'ar' ? ar : t.lang === 'en' ? en : fr);

  const handleClearAudio = async () => {
    const name = allRiwayat ? lbl('tous les récitants', 'جميع القراء', 'all reciters') : (t.lang === 'ar' ? RECITERS[selectedReciter as ReciterId].nameAr : RECITERS[selectedReciter as ReciterId].name);
    if (!window.confirm(lbl(`Effacer l'audio enregistré de ${name} ?`, `حذف الصوت المحفوظ لـ ${name}؟`, `Delete saved audio for ${name}?`))) return;
    const ok = await clearAudioCache(allRiwayat ? undefined : (selectedReciter as ReciterId));
    refresh((n) => n + 1);
    ok ? toast.success(lbl('Audio enregistré effacé', 'تم حذف الصوت المحفوظ', 'Saved audio deleted')) : toast.error(lbl('Effacement impossible', 'تعذر الحذف', 'Could not delete'));
  };

  const allRiwayat = selectedReciter === 'all';
  const targetReciters: ReciterId[] = allRiwayat
    ? DOWNLOADABLE_RECITERS.map((r) => r.id)
    : [selectedReciter as ReciterId];

  const audioCachedCount = allRiwayat
    ? Math.min(...targetReciters.map((r) => getCachedSurahCount(r)))
    : getCachedSurahCount(selectedReciter as ReciterId);
  const textCachedCount = getCachedTextSurahCount();
  const tafsirCachedCount = getCachedTafsirSurahCount();

  const isDownloading = isAudioDownloading || isTafsirDownloading || isTextDownloading;

  const handleDownloadAll = async () => {
    try {
      if (activeTab === 'audio') {
        for (const reciterId of targetReciters) {
          toast.info(`Téléchargement audio — ${RECITERS[reciterId].name}`);
          await downloadAllSurahs(reciterId);
        }
        toast.success(allRiwayat ? 'Les trois lectures sont hors connexion !' : 'Audio téléchargé !');
      } else if (activeTab === 'text') {
        toast.info('Téléchargement du texte coranique...');
        await downloadAllText();
        toast.success('Texte téléchargé !');
      } else {
        toast.info('Activation du Tafsir hors ligne...');
        await downloadAllTafsir();
        toast.success('Tafsir disponible hors ligne !');
      }
    } catch {
      toast.error('Téléchargement interrompu. Vérifiez la connexion et l’espace libre.');
    }
  };

  const handleDownloadEverything = async () => {
    try {
      toast.info(lbl('Téléchargement de tous les packs…', 'تحميل جميع الحزم…', 'Downloading all packs…'));
      await downloadAllText();
      await downloadAllTafsir();
      for (const r of DOWNLOADABLE_RECITERS) {
        toast.info(`${lbl('Audio', 'الصوت', 'Audio')} — ${t.lang === 'ar' ? RECITERS[r.id].nameAr : RECITERS[r.id].name}`);
        await downloadAllSurahs(r.id);
      }
      refresh((n) => n + 1);
      toast.success(lbl('Tous les packs sont disponibles hors ligne', 'جميع الحزم متاحة دون اتصال', 'All packs available offline'));
    } catch {
      toast.error(lbl('Téléchargement interrompu. Vérifiez la connexion et l’espace libre.', 'توقف التحميل. تحقق من الاتصال والمساحة.', 'Download interrupted. Check connection and free space.'));
    }
  };

  const handleDownloadSurah = async (surahNum: number) => {
    try {
      if (activeTab === 'audio') {
        for (const reciterId of targetReciters) {
          await downloadSurahAudio(reciterId, surahNum);
        }
        toast.success(`Audio sourate ${surahNum} disponible hors ligne`);
      } else if (activeTab === 'text') {
        await downloadSurahText(surahNum);
        toast.success(`Texte sourate ${surahNum} disponible hors ligne`);
      } else {
        await downloadSurahTafsir(surahNum);
        toast.success(`Tafsir sourate ${surahNum} disponible hors ligne`);
      }
    } catch {
      toast.error(`Échec du téléchargement de la sourate ${surahNum}`);
    }
  };

  const isSurahDone = (surahNum: number) => {
    if (activeTab === 'audio') return targetReciters.every((r) => isSurahCached(r, surahNum));
    if (activeTab === 'text') return isTextSurahCached(surahNum);
    return isTafsirSurahCached(surahNum);
  };

  const currentDownloadingSurah = activeTab === 'audio' ? audioDownloadingSurah : activeTab === 'text' ? textDownloadingSurah : tafsirDownloadingSurah;
  const currentProgress = activeTab === 'audio' ? audioProgress : activeTab === 'text' ? textProgress : tafsirProgress;
  const currentCachedCount = activeTab === 'audio' ? audioCachedCount : activeTab === 'text' ? textCachedCount : tafsirCachedCount;

  const tabs: { id: DownloadTab; label: string; icon: React.ReactNode }[] = [
    { id: 'audio', label: t('audio'), icon: <Download className="h-3 w-3" /> },
    { id: 'text', label: t('text'), icon: <FileText className="h-3 w-3" /> },
    { id: 'tafsir', label: t('tafsir'), icon: <BookOpen className="h-3 w-3" /> },
  ];

  return (
    <div className="min-w-0 space-y-3">
      <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
        <Wifi className="h-3.5 w-3.5 text-primary" />
        {t('offlineDownload')}
      </Label>

      <Button size="sm" className="h-auto w-full whitespace-normal break-words py-2 text-xs leading-relaxed" onClick={handleDownloadEverything} disabled={isDownloading}>
        <Download className="h-3.5 w-3.5 mr-1" />
        {lbl('Tout télécharger : texte, 3 Tafsirs, traductions et tous les audios (~5 Go)', 'تحميل الكل: النص والتفاسير الثلاثة والترجمات وكل التلاوات (~5 جيجا)', 'Download everything: text, 3 Tafsirs, translations and all audio (~5 GB)')}
      </Button>

      {/* Tab selector */}
      <div className="flex gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => { setActiveTab(tab.id); setShowSurahList(false); }}
            className={`flex-1 flex items-center justify-center gap-1 p-2 rounded-lg border-2 text-xs font-medium transition-all ${
              activeTab === tab.id
                ? 'border-primary ring-2 ring-primary/30 bg-primary/10 text-foreground'
                : 'border-border hover:border-primary/50 bg-muted/50 text-foreground'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Reciter selector (only for audio) */}
      {activeTab === 'audio' && (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {DOWNLOADABLE_RECITERS.map((r) => (
            <Button
              key={r.id}
              variant="outline"
              onClick={() => { setSelectedReciter(r.id); setShowSurahList(false); }}
              className={`h-auto min-h-10 whitespace-normal p-2 rounded-lg border-2 text-xs font-medium transition-all ${
                selectedReciter === r.id
                  ? 'border-primary ring-2 ring-primary/30 bg-primary/10 text-foreground'
                  : 'border-border hover:border-primary/50 bg-muted/50 text-foreground'
              }`}
            >
              {t.lang === 'ar' ? RECITERS[r.id].nameAr : r.label}
            </Button>
          ))}
        </div>
      )}

      {activeTab === 'audio' && (
        <button
          onClick={() => { setSelectedReciter('all'); setShowSurahList(false); }}
          className={`w-full p-2 rounded-lg border-2 text-xs font-semibold transition-all ${
            allRiwayat
              ? 'border-primary ring-2 ring-primary/30 bg-primary/10 text-foreground'
              : 'border-border hover:border-primary/50 bg-muted/50 text-foreground'
          }`}
        >
          {t('threeReadings')}
        </button>
      )}

      {/* Status */}
      <p className="text-xs text-muted-foreground">
        {currentCachedCount}/114 {t('cachedSurahs')}
        {activeTab === 'audio' && allRiwayat && ` (${t('threeReadings')})`}
      </p>

      {activeTab === 'audio' && (
        <div className="grid grid-cols-3 gap-1.5 text-[11px] text-muted-foreground">
          {DOWNLOADABLE_RECITERS.map((r) => (
            <span key={r.id} className="rounded-md bg-muted/50 px-1.5 py-1 text-center">
              {r.label.slice(2)} : {getCachedSurahCount(r.id)}/114
            </span>
          ))}
        </div>
      )}


      {/* Progress bar during download */}
      {isDownloading && (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>{t('surah')} {currentDownloadingSurah} — {currentProgress}%</span>
          </div>
          <Progress value={currentProgress} className="h-2" />
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1 text-xs"
          onClick={handleDownloadAll}
          disabled={isDownloading}
        >
          <Download className="h-3.5 w-3.5 mr-1" />
          {t('downloadAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1 text-xs"
          onClick={() => setShowSurahList(!showSurahList)}
          disabled={isDownloading}
        >
          {showSurahList ? t('hide') : t('bySurah')}
        </Button>
      </div>

      {activeTab === 'audio' && (
        <div className="space-y-2 rounded-lg border border-border p-2">
          <Button variant="outline" size="sm" className="w-full text-xs text-destructive" onClick={handleClearAudio} disabled={isDownloading}>
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            {lbl('Vider le cache audio', 'مسح الصوت المحفوظ', 'Clear audio cache')}
          </Button>
          <label className="flex items-center justify-between gap-2 text-xs text-foreground">
            <span>{lbl('Toujours lire en ligne (son direct)', 'القراءة عبر الإنترنت دائماُ', 'Always play online')}</span>
            <Switch checked={onlineOnly} onCheckedChange={(v) => { setOnlineOnly(v); setOnlineOnlyAudio(v); }} />
          </label>
        </div>
      )}

      {/* Surah-by-surah list */}
      {showSurahList && (
        <ScrollArea className="h-48 border border-border rounded-lg">
          <div className="p-1 space-y-0.5">
            {surahs.map((s) => {
              const cached = isSurahDone(s.number);
              return (
                <button
                  key={s.number}
                  onClick={() => !cached && !isDownloading && handleDownloadSurah(s.number)}
                  disabled={cached || isDownloading}
                  className={`w-full flex items-center justify-between p-1.5 rounded text-xs transition-colors ${
                    cached
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-muted/80 text-foreground'
                  }`}
                >
                  <span className="truncate">
                    {s.number}. {t.lang === 'ar' ? s.nameArabic : s.name}
                  </span>
                  {cached ? (
                    <Check className="h-3 w-3 text-primary flex-shrink-0" />
                  ) : (
                    currentDownloadingSurah === s.number ? (
                      <Loader2 className="h-3 w-3 animate-spin flex-shrink-0" />
                    ) : (
                      <Download className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                    )
                  )}
                </button>
              );
            })}
          </div>
        </ScrollArea>
      )}
    </div>
  );
};
