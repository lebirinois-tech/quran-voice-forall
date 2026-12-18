import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { applyRecordingEffect, type RecordingEffect } from '@/lib/recordingEffects';
import { recordingMp3Filename, recordingToMp3 } from '@/lib/recordingMp3';
import { useAppLang } from '@/lib/i18n';
import { toast } from 'sonner';

export function RecordingEffectsPlayer({ src, filename, onKeep, download = true, keepDisabled = false }: {
  src: string;
  filename: string;
  onKeep?: (mp3: Blob) => void | Promise<void>;
  download?: boolean;
  keepDisabled?: boolean;
}) {
  const lang = useAppLang();
  const L = (fr: string, ar: string, en: string) => lang === 'ar' ? ar : lang === 'en' ? en : fr;
  const [effect, setEffect] = useState<RecordingEffect>('none');
  const [rendered, setRendered] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ownedUrl = useRef<string | null>(null);
  const request = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    setEffect('none'); setRendered(null); setBusy(false);
    return () => {
      request.current++;
      if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
      ownedUrl.current = null;
    };
  }, [src]);
  const choose = async (value: RecordingEffect) => {
    const id = ++request.current;
    audio.current?.pause();
    setEffect(value); setRendered(null);
    if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
    ownedUrl.current = null;
    if (value === 'none') { setBusy(false); return; }
    setBusy(true);
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error('Recording unavailable');
      const blob = await applyRecordingEffect(await response.blob(), value);
      if (id !== request.current) return;
      const url = URL.createObjectURL(blob); ownedUrl.current = url; setRendered(url);
    } catch {
      if (id === request.current) {
        setEffect('none');
        toast.error(L('Cet effet ne peut pas être appliqué. L’enregistrement original reste disponible.','تعذّر تطبيق التأثير. التسجيل الأصلي محفوظ.','This effect could not be applied. The original recording is still available.'));
      }
    } finally { if (id === request.current) setBusy(false); }
  };
  const keep = async () => {
    if (keepDisabled || busy) return;
    const id = ++request.current;
    setBusy(true);
    try {
      const response = await fetch(rendered ?? src);
      if (!response.ok) throw new Error('Recording unavailable');
      const mp3 = await recordingToMp3(await response.blob());
      if (id !== request.current) return;
      if (download) {
        const url = URL.createObjectURL(mp3);
        const link = document.createElement('a'); link.href = url;
        link.download = recordingMp3Filename(filename, effect);
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        toast.success(L('Enregistrement MP3 conservé sur l’appareil','تم حفظ تسجيل MP3 على الجهاز','MP3 recording saved on the device'));
      }
      await onKeep?.(mp3);
    } catch {
      if (id === request.current) toast.error(L('Impossible de créer le MP3. Votre enregistrement reste disponible pour réessayer.','تعذّر إنشاء MP3. التسجيل محفوظ ويمكنك المحاولة مجددًا.','Could not create the MP3. Your recording is still available to retry.'));
    } finally { if (id === request.current) setBusy(false); }
  };
  return <div className="space-y-2">
    <audio ref={audio} controls src={rendered ?? src} className="w-full" aria-label={L('Écouter l’enregistrement','الاستماع إلى التسجيل','Listen to the recording')} />
    <p className="text-sm font-medium">{L('Appliquer un effet','تطبيق تأثير','Apply an effect')}</p>
    <div className="flex items-center gap-2">
      <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <Select disabled={busy} value={effect} onValueChange={value => void choose(value as RecordingEffect)}>
        <SelectTrigger aria-label={L('Appliquer un effet','تطبيق تأثير','Apply an effect')} className="min-w-0 flex-1"><SelectValue /></SelectTrigger>
        <SelectContent className="z-[150]">
          <SelectItem value="none">{L('Sans effet (original)','بدون تأثير (الأصلي)','No effect (original)')}</SelectItem>
          <SelectItem value="light">{L('Écho léger','صدى خفيف','Light echo')}</SelectItem>
          <SelectItem value="room">{L('Salle','قاعة','Room')}</SelectItem>
          <SelectItem value="mosque">{L('Mosquée','مسجد','Mosque')}</SelectItem>
          <SelectItem value="karaoke">{L('Karaoké','كاريوكي','Karaoke')}</SelectItem>
        </SelectContent>
      </Select>
      {busy && <Loader2 role="status" aria-label={L('Application de l’effet','تطبيق التأثير','Applying effect')} className="h-4 w-4 animate-spin" />}
    </div>
    <Button size="sm" disabled={busy || keepDisabled} onClick={() => void keep()} className="gap-2">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{L('Conserver','حفظ','Keep')} MP3</Button>
  </div>;
}