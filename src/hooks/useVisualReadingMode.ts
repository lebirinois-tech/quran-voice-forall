import { useSyncExternalStore } from 'react';

const KEY = 'quran-visual-reading-mode';
const EVENT = 'quran-visual-reading-mode-change';
export function setVisualReadingMode(enabled: boolean) {
  localStorage.setItem(KEY, enabled ? '1' : '0');
  window.dispatchEvent(new Event(EVENT));
}
export function useVisualReadingMode() {
  return useSyncExternalStore(listener => {
    window.addEventListener(EVENT, listener);
    window.addEventListener('storage', listener);
    return () => {
      window.removeEventListener(EVENT, listener);
      window.removeEventListener('storage', listener);
    };
  }, () => localStorage.getItem(KEY) === '1', () => false);
}