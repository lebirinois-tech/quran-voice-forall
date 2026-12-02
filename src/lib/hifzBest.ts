/** Best Hifz attempt per passage, kept on the device (IndexedDB) with its recording when one exists. */
export interface HifzBest { key: string; score: number; correct: number; wrong: number; missed: number; date: string; audio?: Blob }

const DB = 'hifz-best', STORE = 'best';
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function getHifzBest(key: string): Promise<HifzBest | undefined> {
  const db = await open();
  return new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export async function putHifzBest(b: HifzBest): Promise<void> {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(b); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
export async function deleteHifzBestAudio(key: string): Promise<void> {
  const b = await getHifzBest(key); if (b) { delete b.audio; await putHifzBest(b); }
}
/** A new attempt replaces the record when it scores higher, or equal while adding a missing recording. */
export function isBetterAttempt(prev: Pick<HifzBest, 'score' | 'audio'> | undefined, score: number, hasAudio: boolean): boolean {
  if (!prev) return true;
  return score > prev.score || (score === prev.score && hasAudio && !prev.audio);
}
