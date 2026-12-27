import { Monitor } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAppLang } from '@/lib/i18n';
import { InstallPlatform } from '@/lib/installPlatform';

const copy = {
  fr: {
    title: 'Installer sur', done: 'Compris',
    note: 'Suivez ces étapes si la fenêtre d’installation ne s’ouvre pas.',
    safari: ['Dans Safari, ouvrez le menu « Fichier ».', 'Choisissez « Ajouter au Dock ».', 'Confirmez avec « Ajouter ».'],
    chrome: ['Ouvrez ce site dans Chrome ou Edge.', 'Cliquez sur l’icône Installer dans la barre d’adresse, ou sur « Installer » dans le menu du navigateur.', 'Confirmez l’installation. Retrouvez ensuite l’application dans vos applications.'],
    safariNote: '« Ajouter au Dock » nécessite macOS Sonoma 14 ou une version ultérieure. Sinon, utilisez Chrome ou Edge.',
    browserNote: 'Si l’option manque, ouvrez le site publié dans une fenêtre normale, hors navigation privée. Le navigateur décide quand proposer l’installation.',
  },
  ar: {
    title: 'التثبيت على', done: 'فهمت', note: 'اتبع هذه الخطوات إذا لم تظهر نافذة التثبيت.',
    safari: ['في Safari، افتح قائمة «ملف».', 'اختر «إضافة إلى Dock».', 'أكد بالضغط على «إضافة».'],
    chrome: ['افتح هذا الموقع في Chrome أو Edge.', 'اضغط على رمز التثبيت في شريط العنوان أو اختر «تثبيت» من قائمة المتصفح.', 'أكد التثبيت. ستجد التطبيق ضمن تطبيقاتك.'],
    safariNote: 'تتطلب الإضافة إلى Dock نظام macOS Sonoma 14 أو أحدث. وإلا استخدم Chrome أو Edge.',
    browserNote: 'إذا لم يظهر الخيار، افتح الموقع المنشور في نافذة عادية خارج التصفح الخاص. يحدد المتصفح وقت إتاحة التثبيت.',
  },
  en: {
    title: 'Install on', done: 'Got it', note: 'Follow these steps if the installation window does not open.',
    safari: ['In Safari, open the “File” menu.', 'Choose “Add to Dock”.', 'Confirm with “Add”.'],
    chrome: ['Open this site in Chrome or Edge.', 'Click the Install icon in the address bar, or choose “Install” in the browser menu.', 'Confirm installation. You can then find the app among your applications.'],
    safariNote: 'Add to Dock requires macOS Sonoma 14 or later. Otherwise, use Chrome or Edge.',
    browserNote: 'If the option is missing, open the published site in a normal window, outside private browsing. The browser decides when installation is available.',
  },
};

export function DesktopInstallDialog({ open, onOpenChange, platform, safari }: {
  open: boolean; onOpenChange: (open: boolean) => void; platform: InstallPlatform; safari: boolean;
}) {
  const lang = useAppLang();
  const text = copy[lang];
  const label = platform === 'chromeos' ? 'ChromeOS' : platform === 'macos' ? 'macOS' : 'Windows / PC';
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <DialogHeader>
        <Monitor className="h-8 w-8 text-primary mx-auto mb-2" />
        <DialogTitle>{text.title} {label}</DialogTitle>
        <DialogDescription>{text.note}</DialogDescription>
      </DialogHeader>
      <ol className="space-y-4 py-2">
        {(safari ? text.safari : text.chrome).map((step, index) => <li key={step} className="flex gap-3 items-start">
          <span className="shrink-0 rounded-full bg-primary/10 text-primary h-8 w-8 flex items-center justify-center font-bold">{index + 1}</span>
          <span className="text-base leading-relaxed">{step}</span>
        </li>)}
      </ol>
      <p className="text-sm text-muted-foreground">{safari ? text.safariNote : text.browserNote}</p>
      <Button onClick={() => onOpenChange(false)}>{text.done}</Button>
    </DialogContent>
  </Dialog>;
}
