/** Recitations the learner chose to keep from the Mushaf: marks the verses and replays the recording, on the device (IndexedDB). */
import type { HifzRange } from './hifzPlan';

export interface HifzKept { key: string; ranges: HifzRange[]; score: number; date: string; audio?: Blob }
export interface HifzKeptState { records: HifzKept[]; playing: string | null }

export const hifzKeptKey = (ranges: HifzRange[]) => JSON.stringify(ranges);

/** The most recent kept passage holding this verse; `first` is the verse that opens it (where the replay icon sits). */
export function keptMarkFor(records: HifzKept[], surah: number, verse: number): { record: HifzKept; first: boolean } | null {
  let found: HifzKept | null = null;
  for (const record of records) {
    if (!record.ranges.some(r => r.surah === surah && verse >= r.from && verse <= r.to)) continue;
    if (!found || record.date > found.date) found = record;
  }
  if (!found) return null;
  const opening = found.ranges[0];
  return { record: found, first: opening.surah === surah && opening.from === verse };
}

export function keptOverlapping(records: HifzKept[], ranges: HifzRange[]): HifzKept[] {
  return records.filter(record => record.ranges.some(a => ranges.some(b => a.surah === b.surah && a.from <= b.to && a.to >= b.from)));
}

const DB = 'hifz-kept', STORE = 'kept';
let state: HifzKeptState = { records: [], playing: null };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const update = (next: Partial<HifzKeptState>) => { state = { ...state, ...next }; listeners.forEach(listener => listener()); };

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function load(): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  loading ??= open().then(db => new Promise<void>((res, rej) => {
    const q = db.transaction(STORE).objectStore(STORE).getAll();
    q.onsuccess = () => { update({ records: q.result as HifzKept[] }); res(); };
    q.onerror = () => rej(q.error);
  })).catch(() => { loading = null; });
  return loading;
}

export function subscribeHifzKept(listener: () => void) {
  listeners.add(listener); void load();
  return () => { listeners.delete(listener); };
}
export const getHifzKeptState = () => state;

export async function saveHifzKept(record: HifzKept): Promise<void> {
  await load();
  const db = await open();
  await new Promise<void>((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(record); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  update({ records: [...state.records.filter(r => r.key !== record.key), record] });
}
export async function deleteHifzKept(key: string): Promise<void> {
  if (state.playing === key) stopPlayback();
  const db = await open();
  await new Promise<void>((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(key); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  update({ records: state.records.filter(r => r.key !== key) });
}

let player: HTMLAudioElement | null = null;
let playerUrl: string | null = null;
function stopPlayback() {
  player?.pause(); player = null;
  if (playerUrl) URL.revokeObjectURL(playerUrl);
  playerUrl = null;
  if (state.playing) update({ playing: null });
}
/** Plays the kept recording of a passage, or stops it when it is already playing. */
export function toggleHifzKeptAudio(key: string) {
  const same = state.playing === key;
  stopPlayback();
  const audio = state.records.find(r => r.key === key)?.audio;
  if (same || !audio) return;
  playerUrl = URL.createObjectURL(audio);
  player = new Audio(playerUrl);
  player.onended = stopPlayback; player.onerror = stopPlayback;
  update({ playing: key });
  void player.play().catch(stopPlayback);
}
