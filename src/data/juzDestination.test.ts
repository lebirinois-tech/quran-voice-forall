import { describe, expect, it } from 'vitest';
import { juzReaderUrl } from './surahs';

describe('destination d\'un Juz', () => {
  it('ouvre le Juz 2 au verset 142 d\'Al-Baqarah, page 22, et non au début de la sourate', () => {
    expect(juzReaderUrl(2)).toBe('/surah/2?verse=142&page=22');
  });
  it('ouvre le Juz 30 à An-Naba, page 582', () => {
    expect(juzReaderUrl(30)).toBe('/surah/78?verse=1&page=582');
  });
  it('refuse un numéro de Juz hors de 1 à 30', () => {
    expect(juzReaderUrl(31)).toBeNull();
  });
});
