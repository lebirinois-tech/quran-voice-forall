import { useState } from 'react';
import { TafsirSourcePicker } from './TafsirSourcePicker';
import { Settings, Volume2, Download, Palette, Check, Type, TextCursor, Languages, BookOpen, List } from 'lucide-react';
import { useTtsLang } from '@/hooks/useTtsLang';
import { setStoredVoiceLang } from '@/hooks/useVoiceCommands';
import { useAppLang, setAppLang, useT, AppLang } from '@/lib/i18n';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import { Label } from './ui/label';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { RECITERS, ReciterId, getSafeReciter } from '@/hooks/useQuranAudio';
import { TextDisplayStyle, FontSize, VerseViewMode } from '@/hooks/useAppSettings';
import { AudioCacheSettings } from './AudioCacheSettings';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useVerseExtra } from '@/hooks/useVerseExtras';
import { Switch } from './ui/switch';
import { useVisualReadingMode, setVisualReadingMode } from '@/hooks/useVisualReadingMode';

interface SettingsDialogProps {
  reciter: ReciterId;
  onReciterChange: (reciter: ReciterId) => void;
  backgroundColor: string;
  onBackgroundColorChange: (color: string) => void;
  textDisplayStyle: TextDisplayStyle;
  onTextDisplayStyleChange: (style: TextDisplayStyle) => void;
  fontSize: FontSize;
  onFontSizeChange: (size: FontSize) => void;
  verseViewMode?: VerseViewMode;
  onVerseViewModeChange?: (mode: VerseViewMode) => void;
  triggerClassName?: string;
  triggerLabel?: string;
}

const BACKGROUND_COLORS = [
  { id: 'default', key: 'bgDefault' as const, value: 'hsl(45, 30%, 96%)' },
  { id: 'white', key: 'bgWhite' as const, value: 'hsl(0, 0%, 100%)' },
  { id: 'sepia', key: 'bgSepia' as const, value: 'hsl(35, 40%, 90%)' },
  { id: 'dark', key: 'bgDark' as const, value: 'hsl(150, 30%, 8%)' },
  { id: 'night', key: 'bgNight' as const, value: 'hsl(220, 20%, 12%)' },
  { id: 'emerald-light', key: 'bgEmerald' as const, value: 'hsl(158, 30%, 95%)' },
];

const TEXT_DISPLAY_STYLES = [
  { id: 'tajweed' as TextDisplayStyle, key: 'styleHafsVerse' as const, descKey: 'styleHafsVerseDesc' as const, icon: '🎨' },
  { id: 'warsh-tajweed' as TextDisplayStyle, key: 'styleWarshVerse' as const, descKey: 'styleWarshVerseDesc' as const, icon: '🕌' },
  { id: 'qalun-tajweed' as TextDisplayStyle, key: 'styleQalunVerse' as const, descKey: 'styleQalunVerseDesc' as const, icon: '🟢' },
  { id: 'pages-hafs' as TextDisplayStyle, key: 'styleHafsPages' as const, descKey: 'styleHafsPagesDesc' as const, icon: '📖' },
  { id: 'pages-warsh' as TextDisplayStyle, key: 'styleWarshPages' as const, descKey: 'styleWarshPagesDesc' as const, icon: '📜' },
  { id: 'pages-qalun' as TextDisplayStyle, key: 'styleQalunPages' as const, descKey: 'styleQalunPagesDesc' as const, icon: '📗' },
];

const FONT_SIZES = [
  { id: 'xxsmall' as FontSize, key: 'fontXXSmall' as const },
  { id: 'xsmall' as FontSize, key: 'fontXSmall' as const },
  { id: 'small' as FontSize, key: 'fontSmall' as const },
  { id: 'medium' as FontSize, key: 'fontMedium' as const },
  { id: 'large' as FontSize, key: 'fontLarge' as const },
  { id: 'xlarge' as FontSize, key: 'fontXLarge' as const },
];

export const SettingsDialog = ({
  reciter,
  onReciterChange,
  backgroundColor,
  onBackgroundColorChange,
  textDisplayStyle,
  onTextDisplayStyleChange,
  fontSize,
  onFontSizeChange,
  verseViewMode,
  onVerseViewModeChange,
  triggerClassName,
  triggerLabel,
}: SettingsDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const visualMode = useVisualReadingMode();
  const [, setScaleTick] = useState(0);
  const [showTranslation, setShowTranslation] = useVerseExtra('translation');
  const [showTafsir, setShowTafsir] = useVerseExtra('tafsir');
  const [, setTtsLang] = useTtsLang();
  const appLang = useAppLang();
  const t = useT();
  const changeLang = (l: AppLang) => {
    setAppLang(l);
    setStoredVoiceLang(l);
    setTtsLang(l === 'en' ? 'en' : 'fr');
  };

  // Riwaya affichée : Hafs, Warsh ou Qaloun, déduite du style courant.
  type Qiraat = 'hafs' | 'warsh' | 'qalun';
  const RIWAYA_KEYS: Record<Qiraat, 'riwayaHafs' | 'riwayaWarsh' | 'riwayaQalun'> = {
    hafs: 'riwayaHafs',
    warsh: 'riwayaWarsh',
    qalun: 'riwayaQalun',
  };
  const activeQiraat: Qiraat = textDisplayStyle.includes('warsh')
    ? 'warsh'
    : textDisplayStyle.includes('qalun')
      ? 'qalun'
      : 'hafs';
  const applyRiwaya = (q: Qiraat) => {
    if (q === activeQiraat) return;
    const inPages = textDisplayStyle.startsWith('pages-');
    const target = (inPages ? `pages-${q}` : q === 'hafs' ? 'tajweed' : `${q}-tajweed`) as TextDisplayStyle;
    onTextDisplayStyleChange(target);
    toast.success(t(RIWAYA_KEYS[q]));
  };
  const [isDownloadingSurah, setIsDownloadingSurah] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const getCurrentSurahNumber = () => {
    const pathMatch = window.location.pathname.match(/\/surah\/(\d+)/);
    return pathMatch ? parseInt(pathMatch[1]) : null;
  };

  const handleDownloadSurah = async () => {
    const surahNumber = getCurrentSurahNumber();
    if (!surahNumber) {
      toast.info(t('openSurahToDownload'));
      return;
    }

    setIsDownloadingSurah(true);
    setDownloadProgress(0);

    try {
      const edition = RECITERS[reciter]?.id ?? 'ar.husary';
      const response = await fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}/${edition}`);
      const data = await response.json();

      if (data.code === 200 && data.data?.ayahs) {
        const ayahs = data.data.ayahs;
        const surahName = data.data.englishName || `Surah-${surahNumber}`;

        for (let i = 0; i < ayahs.length; i++) {
          const ayah = ayahs[i];
          if (ayah?.audio) {
            const audioResponse = await fetch(ayah.audio);
            const blob = await audioResponse.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${surahName}_Verset_${ayah.numberInSurah}_${RECITERS[reciter]?.name ?? reciter}.mp3`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }
          setDownloadProgress(Math.round(((i + 1) / ayahs.length) * 100));
          await new Promise(resolve => setTimeout(resolve, 200));
        }

        toast.success(`${surahName} (${ayahs.length})`);
      }
    } catch (error) {
      console.error('Download error:', error);
      toast.error(t('downloadError'));
    } finally {
      setIsDownloadingSurah(false);
      setDownloadProgress(0);
    }
  };

  const handleOpenQuranDownloadLink = () => {
    const quranicAudioId = RECITERS[reciter]?.quranicAudioId ?? 18;
    window.open(`https://quranicaudio.com/quran/${quranicAudioId}`, '_blank');
    toast.info(t('redirectQuranicAudio'));
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size={triggerLabel ? 'default' : 'icon'}
          className={cn('text-primary-foreground hover:bg-primary-foreground/10', triggerClassName)}
          aria-label={t('settings')}
        >
          <Settings className="h-5 w-5" />
          {triggerLabel && <span>{triggerLabel}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="z-[120] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-md bg-card border-border max-h-[85dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6"
        dir={appLang === 'ar' ? 'rtl' : 'ltr'}
      >
        <DialogHeader>
          <DialogTitle className="text-foreground flex items-center gap-2 text-base">
            <Settings className="h-4 w-4" />
            {t('settings')}
          </DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-4 py-2">
          {/* Langue de l'application */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <Languages className="h-3.5 w-3.5 text-primary" />
              {t('language')}
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'fr', name: '🇫🇷 Français' },
                { id: 'ar', name: '🇸🇦 العربية' },
                { id: 'en', name: '🇬🇧 English' },
              ] as const).map((l) => (
                <button
                  key={l.id}
                  onClick={() => {
                    changeLang(l.id);
                    toast.success(l.name);
                  }}
                  className={cn(
                    'p-2 rounded-lg border-2 text-xs font-medium text-foreground transition-all',
                    appLang === l.id ? 'border-primary bg-primary/10' : 'border-border bg-muted/50'
                  )}
                >
                  {l.name}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t('languageHint')}</p>
          </div>

          {/* Mode de lecture : Versets ou Pages (riwaya conservée) */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              {t('readingMode')}
            </Label>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                { id: 'verses', pages: false, nameKey: 'verses' as const, descKey: 'readingModeVersesDesc' as const, icon: List },
                { id: 'pages', pages: true, nameKey: 'pages' as const, descKey: 'readingModePagesDesc' as const, icon: BookOpen },
              ]).map((m) => {
                const active = !visualMode && textDisplayStyle.startsWith('pages-') === m.pages;
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setVisualReadingMode(false);
                      const target: TextDisplayStyle = m.pages
                        ? textDisplayStyle.includes('warsh')
                          ? 'pages-warsh'
                          : textDisplayStyle.includes('qalun')
                            ? 'pages-qalun'
                            : 'pages-hafs'
                        : textDisplayStyle.includes('warsh')
                          ? 'warsh-tajweed'
                          : textDisplayStyle.includes('qalun')
                            ? 'qalun-tajweed'
                            : 'tajweed';
                      if (target !== textDisplayStyle) {
                        onTextDisplayStyleChange(target);
                        toast.success(m.pages ? t('pages') : t('verses'));
                      }
                    }}
                    className={cn(
                      'p-2 rounded-lg border-2 text-start transition-all',
                      active
                        ? 'border-primary ring-2 ring-primary/30 bg-primary/10'
                        : 'border-border bg-muted/50 hover:border-primary/50'
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
                      {t(m.nameKey)}
                      {active && <Check className="h-3 w-3 shrink-0 text-primary" />}
                    </span>
                    <span className="mt-1 block text-[10px] leading-tight text-muted-foreground">
                      {t(m.descKey)}
                    </span>
                  </button>
                );
              })}
              <button type="button" aria-pressed={visualMode} onClick={() => {
                const target = `pages-${activeQiraat}` as TextDisplayStyle;
                onTextDisplayStyleChange(target);
                setVisualReadingMode(true);
              }} className={cn('col-span-2 rounded-lg border-2 p-2 text-start', visualMode ? 'border-primary bg-primary/10 ring-2 ring-primary/30' : 'border-border bg-muted/50')}>
                <span className="flex items-center gap-1.5 text-xs font-semibold"><BookOpen className="h-3.5 w-3.5 text-primary" />{t('visualMemorization')}{visualMode && <Check className="h-3 w-3 text-primary" />}</span>
                <span className="mt-1 block text-[10px] text-muted-foreground">{t('visualMemorizationDesc')}</span>
              </button>
            </div>
            <p className="text-xs text-muted-foreground">{t('readingModeHint')}</p>
          </div>

          {/* Riwaya : Hafs, Warsh ou Qaloun — mode et récitateur conservés */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              {t('riwaya')}
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'hafs' as Qiraat, key: 'riwayaHafs' as const },
                { id: 'warsh' as Qiraat, key: 'riwayaWarsh' as const },
                { id: 'qalun' as Qiraat, key: 'riwayaQalun' as const },
              ]).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={activeQiraat === r.id}
                  onClick={() => applyRiwaya(r.id)}
                  className={cn(
                    'p-2 rounded-lg border-2 text-xs font-semibold text-center transition-all',
                    activeQiraat === r.id
                      ? 'border-primary ring-2 ring-primary/30 bg-primary/10 text-foreground'
                      : 'border-border bg-muted/50 text-foreground hover:border-primary/50'
                  )}
                >
                  {t(r.key)}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t('riwayaHint')}</p>
          </div>

          {/* Récitateur — automatique selon la riwaya affichée */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <Volume2 className="h-3.5 w-3.5 text-primary" />
              {t('reciter')}
            </Label>
            <div className="grid gap-1.5">
              {(Object.keys(RECITERS) as ReciterId[])
                .filter((id) => RECITERS[id].qiraat === activeQiraat)
                .map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onReciterChange(id)}
                    className={cn(
                      'p-2.5 rounded-lg border-2 text-sm text-start transition-all',
                      id === getSafeReciter(reciter)
                        ? 'border-primary ring-2 ring-primary/30 bg-primary/10 text-foreground font-semibold'
                        : 'border-border bg-muted/50 text-foreground',
                    )}
                  >
                    {appLang === 'ar' ? RECITERS[id].nameAr : RECITERS[id].name}
                  </button>
                ))}
            </div>
          </div>


          {/* Verse view mode — only relevant for verse-based (non "pages-") styles */}
          {onVerseViewModeChange && !textDisplayStyle.startsWith('pages-') && (
            <div className="space-y-2">
              <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
                <Type className="h-3.5 w-3.5 text-primary" />
                {t('verseDisplay')}
              </Label>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { id: 'scroll' as VerseViewMode, nameKey: 'scrollMode' as const, descKey: 'scrollModeDesc' as const },
                  { id: 'page' as VerseViewMode, nameKey: 'pageMode' as const, descKey: 'pageModeDesc' as const },
                ]).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onVerseViewModeChange(m.id)}
                    className={`p-2 rounded-lg border-2 transition-all text-left ${
                      verseViewMode === m.id
                        ? 'border-primary ring-2 ring-primary/30 bg-primary/10'
                        : 'border-border hover:border-primary/50 bg-muted/50'
                    }`}
                    aria-label={t(m.nameKey)}
                  >
                    <span className="block text-xs font-medium text-foreground">{t(m.nameKey)}</span>
                    <span className="block text-[10px] text-muted-foreground">{t(m.descKey)}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t('themeKept')}</p>
            </div>
          )}

          {/* Traduction / Tafsir sous les versets */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <Type className="h-3.5 w-3.5 text-primary" />
              {t('verseExtras')}
            </Label>
            <div className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
              <Label htmlFor="show-translation" className="text-sm text-foreground cursor-pointer">{t('showTranslation')}</Label>
              <Switch id="show-translation" checked={showTranslation} onCheckedChange={setShowTranslation} />
            </div>
            <div className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
              <Label htmlFor="show-tafsir" className="text-sm text-foreground cursor-pointer">{t('showTafsir')}</Label>
              <Switch id="show-tafsir" checked={showTafsir} onCheckedChange={setShowTafsir} />
            </div>
            <TafsirSourcePicker className="justify-start pt-1" />
          </div>

          {/* Font Size */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <TextCursor className="h-3.5 w-3.5 text-primary" />
              {t('fontSize')}
            </Label>
            {(() => {
              const isPages = textDisplayStyle.startsWith('pages-');
              const idx = Math.max(0, FONT_SIZES.findIndex((s) => s.id === fontSize));
              const readScale = () => {
                const raw = Number(localStorage.getItem('mushaf-font-scale'));
                return Number.isFinite(raw) && raw >= 60 && raw <= 160 ? raw : 100;
              };
              const scale = isPages ? readScale() : 0;
              const step = (d: number) => {
                if (isPages) {
                  const next = Math.min(160, Math.max(60, readScale() + d * 10));
                  localStorage.setItem('mushaf-font-scale', String(next));
                  window.dispatchEvent(new CustomEvent('mushaf-font-scale-change', { detail: next }));
                  setScaleTick((n) => n + 1);
                  return;
                }
                onFontSizeChange(FONT_SIZES[Math.min(FONT_SIZES.length - 1, Math.max(0, idx + d))].id);
              };
              const atMin = isPages ? scale <= 60 : idx === 0;
              const atMax = isPages ? scale >= 160 : idx === FONT_SIZES.length - 1;
              return (
                <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-border bg-muted/50 p-1.5">
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    disabled={atMin}
                    className="h-9 w-12 rounded-md border-2 border-primary text-sm font-bold text-primary disabled:opacity-40"
                    aria-label="A-"
                  >A-</button>
                  <span className="text-xs font-medium text-foreground">
                    {isPages ? `${scale}%` : t(FONT_SIZES[idx].key)}
                  </span>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    disabled={atMax}
                    className="h-9 w-12 rounded-md border-2 border-primary text-base font-bold text-primary disabled:opacity-40"
                    aria-label="A+"
                  >A+</button>
                </div>
              );
            })()}
          </div>

          {/* Background Color */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <Palette className="h-3.5 w-3.5 text-primary" />
              {t('bgColor')}
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
              {BACKGROUND_COLORS.map((color) => (
                <button
                  key={color.id}
                  onClick={() => onBackgroundColorChange(color.value)}
                  className={`p-2 rounded-lg border-2 transition-all ${
                    backgroundColor === color.value
                      ? 'border-primary ring-2 ring-primary/30'
                      : 'border-border hover:border-primary/50'
                  }`}
                  style={{ backgroundColor: color.value }}
                  aria-label={t(color.key)}
                >
                  <span
                    className={`text-xs font-medium ${
                      color.id === 'dark' || color.id === 'night'
                        ? 'text-white'
                        : 'text-foreground'
                    }`}
                  >
                    {t(color.key)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Offline Audio Cache */}
          <AudioCacheSettings />

          {/* Download Audio */}
          <div className="space-y-2">
            <Label className="text-foreground flex items-center gap-2 text-sm font-semibold">
              <Download className="h-3.5 w-3.5 text-primary" />
              {t('downloadAudio')}
            </Label>
            <div className="space-y-1.5">
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={handleDownloadSurah}
                disabled={isDownloadingSurah || !getCurrentSurahNumber()}
              >
                {isDownloadingSurah ? (
                  <>
                    <Download className="h-3.5 w-3.5 mr-2 animate-pulse" />
                    {downloadProgress}%
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5 mr-2" />
                    📖 {t('surahDownload')}
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={handleOpenQuranDownloadLink}
              >
                <Download className="h-3.5 w-3.5 mr-2" />
                📚 {t('fullQuran')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('reciter')}: {appLang === 'ar' ? RECITERS[getSafeReciter(reciter)].nameAr : RECITERS[getSafeReciter(reciter)].name}
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
