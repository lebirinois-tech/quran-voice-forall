import { useEffect, useRef } from 'react';
import { useAppLang } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface Props {
  value: string;
  onChange: (text: string) => void;
  autoFocus?: boolean;
  rows?: number;
  className?: string;
}

/**
 * iPhone and iPad Safari expose no speech-recognition engine. The keyboard's own dictation
 * microphone is the only way to enter a recitation there, so the words are read back from this
 * field and fed to the same matcher as any other engine.
 */
export function DictationField({ value, onChange, autoFocus, rows = 3, className }: Props) {
  const lang = useAppLang();
  const L = (fr: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {L('Appuyez sur le micro du clavier iPhone, puis récitez : les mots s’affichent ici et suivent la page en direct.',
          'اضغط ميكروفون لوحة مفاتيح الآيفون ثم اتلُ: تظهر الكلمات هنا وتُتابِع الصفحة مباشرةً.',
          'Tap the iPhone keyboard microphone and recite: words appear here and follow the page live.')}
      </p>
      <textarea
        ref={ref}
        dir="rtl"
        lang="ar"
        rows={rows}
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label={L('Texte dicté de la récitation', 'نص التلاوة المملى', 'Dictated recitation text')}
        className={cn('w-full rounded-md border border-input bg-background p-3 font-amiri text-xl leading-loose', className)}
      />
    </div>
  );
}
