import { describe, expect, it } from 'vitest';
import { keptMarkFor, keptOverlapping, type HifzKept } from './hifzKept';

const kept = (ranges: HifzKept['ranges'], date: string): HifzKept => ({ key: JSON.stringify(ranges), ranges, score: 90, date });

describe('versets conservés', () => {
  const records = [kept([{ surah: 2, from: 142, to: 145 }], '2026-12-10'), kept([{ surah: 86, from: 15, to: 17 }, { surah: 87, from: 1, to: 3 }], '2026-12-11')];

  it('marque chaque verset de la plage conservée et aucun autre', () => {
    expect(keptMarkFor(records, 2, 143)?.first).toBe(false);
    expect(keptMarkFor(records, 2, 145)).not.toBeNull();
    expect(keptMarkFor(records, 2, 141)).toBeNull();
    expect(keptMarkFor(records, 2, 146)).toBeNull();
    expect(keptMarkFor(records, 3, 143)).toBeNull();
  });

  it('place l’icône d’écoute sur le premier verset de la plage, même sur deux sourates', () => {
    expect(keptMarkFor(records, 2, 142)?.first).toBe(true);
    expect(keptMarkFor(records, 86, 15)?.first).toBe(true);
    expect(keptMarkFor(records, 87, 1)?.first).toBe(false);
  });

  it('retrouve les enregistrements qui recoupent une sélection', () => {
    expect(keptOverlapping(records, [{ surah: 2, from: 145, to: 150 }])).toHaveLength(1);
    expect(keptOverlapping(records, [{ surah: 2, from: 146, to: 150 }])).toHaveLength(0);
  });
});
