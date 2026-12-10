import { useSyncExternalStore } from 'react';
import { getHifzKeptState, subscribeHifzKept } from '@/lib/hifzKept';

/** Kept recitations shared by every verse marker: one load, one subscription source. */
export const useHifzKept = () => useSyncExternalStore(subscribeHifzKept, getHifzKeptState);
