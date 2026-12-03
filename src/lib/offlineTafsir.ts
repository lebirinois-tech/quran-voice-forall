// Offline-first Tafsir provider. Bundled JSON files under /data, precached by the service worker.
// The user chooses one Tafsir source; Arabic text comes from that source and FR/EN from its
// official translation (Al-Mukhtasar FR/EN for Al-Mukhtasar and As-Sa'di, which has no FR/EN).
// Structure: { [surah: string]: { [verse: string]: string } }
import { useEffect, useState, useCallback } from 'react';

type SurahMap = Record<string, Record<string, string>>;
type Lang = 'ar' | 'fr' | 'en';
export type TafsirSource = 'muyassar' | 'mukhtasar' | 'saadi';

export const TAFSIR_SOURCES: { id: TafsirSource; ar: string; fr: string; en: string }[] = [
  { id: 'muyassar', ar: 'التفسير الميسر', fr: 'Al-Muyassar', en: 'Al-Muyassar' },
  { id: 'mukhtasar', ar: 'المختصر في التفسير', fr: 'Al-Mukhtasar', en: 'Al-Mukhtasar' },
  { id: 'saadi', ar: 'تفسير السعدي', fr: "As-Sa'di", en: "As-Sa'di" },
];

const FILES: Record<TafsirSource, Record<Lang, string>> = {
  muyassar: { ar: '/data/tafsir-muyassar-ar.json', fr: '/data/tafsir-montada-fr.json', en: '/data/tafsir-mukhtasar-en.json' },
  mukhtasar: { ar: '/data/tafsir-mukhtasar-ar.json', fr: '/data/tafsir-mukhtasar-fr.json', en: '/data/tafsir-mukhtasar-en.json' },
  saadi: { ar: '/data/tafsir-saadi-ar.json', fr: '/data/tafsir-mukhtasar-fr.json', en: '/data/tafsir-mukhtasar-en.json' },
};

const KEY = 'quran-tafsir-source';
const EVENT = 'quran-tafsir-source-change';

export function getTafsirSource(): TafsirSource {
  const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  return v === 'mukhtasar' || v === 'saadi' ? v : 'muyassar';
}

export function setTafsirSource(s: TafsirSource) {
  localStorage.setItem(KEY, s);
  window.dispatchEvent(new Event(EVENT));
}

export function getTafsirSourceLabel(lang: Lang, s: TafsirSource = getTafsirSource()) {
  return TAFSIR_SOURCES.find(x => x.id === s)![lang];
}

export function useTafsirSource(): [TafsirSource, (s: TafsirSource) => void] {
  const [v, setV] = useState(getTafsirSource);
  useEffect(() => {
    const sync = () => setV(getTafsirSource());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  return [v, useCallback((s: TafsirSource) => setTafsirSource(s), [])];
}

const memCache: Record<string, SurahMap> = {};
const inflight: Record<string, Promise<SurahMap | null>> = {};

async function loadFile(url: string): Promise<SurahMap | null> {
  if (memCache[url]) return memCache[url];
  if (url in inflight) return inflight[url];
  const p = (async () => {
    try {
      let res: Response | undefined;
      try { res = await fetch(url, { cache: 'force-cache' }); } catch { res = undefined; }
      if ((!res || !res.ok) && typeof caches !== 'undefined') res = (await caches.match(url)) ?? res;
      if (!res || !res.ok) return null;
      const data = (await res.json()) as SurahMap;
      memCache[url] = data;
      return data;
    } catch (e) {
      console.warn('[offlineTafsir] load failed', url, e);
      return null;
    } finally {
      delete inflight[url];
    }
  })();
  inflight[url] = p;
  return p;
}

export async function getOfflineTafsir(surah: number, verse: number, lang: Lang, source: TafsirSource = getTafsirSource()): Promise<string | null> {
  const map = await loadFile(FILES[source][lang]);
  return map?.[String(surah)]?.[String(verse)] ?? null;
}

/** Synchronous accessor; returns null if the file has not been loaded yet. */
export function getOfflineTafsirSync(surah: number, verse: number, lang: Lang): string | null {
  return memCache[FILES[getTafsirSource()][lang]]?.[String(surah)]?.[String(verse)] ?? null;
}

/** Preload the chosen source so it is cached by the service worker and ready offline. */
export function preloadOfflineTafsir(): void {
  if (typeof window === 'undefined') return;
  const files = FILES[getTafsirSource()];
  setTimeout(() => { void loadFile(files.ar); }, 1500);
  setTimeout(() => { void loadFile(files.fr); }, 3000);
  setTimeout(() => { void loadFile(files.en); }, 4500);
}

export const DATA_PACK_CACHE = 'quran-data-packs-v1';

/** Every bundled Tafsir file (all sources, Arabic/French/English). */
export const ALL_TAFSIR_FILES = Array.from(new Set(Object.values(FILES).flatMap((f) => Object.values(f))));

/** Download every Tafsir pack into persistent Cache Storage so all sources work offline. */
export async function downloadAllTafsirPacks(onProgress?: (percent: number) => void): Promise<void> {
  const cache = typeof caches !== 'undefined' ? await caches.open(DATA_PACK_CACHE) : null;
  for (let i = 0; i < ALL_TAFSIR_FILES.length; i++) {
    const url = ALL_TAFSIR_FILES[i];
    const res = await fetch(url, { cache: 'reload' });
    if (!res.ok) throw new Error(`Tafsir indisponible: ${url}`);
    if (cache) await cache.put(url, res.clone());
    memCache[url] = (await res.json()) as SurahMap;
    onProgress?.(Math.round(((i + 1) / ALL_TAFSIR_FILES.length) * 100));
  }
}
