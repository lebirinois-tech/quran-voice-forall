import { HAFS_SILENT_MARK, hafsTajweedDisplayText } from './hafsDisplay';

// Apply basic Tajweed coloring to plain Arabic Quran text (Warsh, Qalun, etc.)
// Uses the same color scheme as the Hafs Tajweed mode (FROZEN — do not modify).
//
// Rules applied (best-effort, suitable for any Riwaya — Hafs / Warsh / Qalun):
//  - Madd  (red    #DD0000): maddah ٓ (U+0653) or superscript alef ٰ (U+0670)
//  - Ghunnah (green #2AAD2A): shaddah ّ on noon/meem
//  - Qalqalah (blue #2E6ECB): ق ط ب ج د carrying sukun ْ
//  - Iqlab (orange #D4740C): noon-sakin (نْ) or tanween (ً ٌ ٍ) followed by ب
//  - Ikhfa  (green  #2AAD2A): noon-sakin/tanween followed by one of
//      ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك
//  - Idgham with Ghunnah (green #2AAD2A): noon-sakin/tanween followed by
//      ي ن م و
//  - Ikhfa / Idgham Shafawi (green #2AAD2A): meem-sakin (مْ) followed by ب or م
//  - Silent (gray  #AAAAAA): letters carrying the small rounded zero ۟
//
// Output is HTML with <span style="color: #xxxxxx;"> wrappers, safe for the
// DOMPurify sanitizer used in the Tajweed pipeline.

// Palette identique à celle du mode Hafs (FROZEN) pour un rendu cohérent
// entre Hafs, Warsh et Qalun.
const COLORS = {
  madd: '#DD0000',
  ghunnah: '#2AAD2A',
  qalqalah: '#2E6ECB',
  iqlab: '#D4740C',
  ikhfa: '#2AAD2A',
  idghamGhunnah: '#2AAD2A',
  silent: '#AAAAAA',
} as const;

// Lettres solaires (lam shamsiyyah, non prononcé → gris comme en Hafs)
const SUN_LETTERS = new Set([
  'ت','ث','د','ذ','ر','ز','س','ش','ص','ض','ط','ظ','ل','ن',
]);
const ALEF_WASLA = '\u0671';
const ALEF = '\u0627';
const LAM = '\u0644';

const QALQALAH_LETTERS = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
const TANWEEN_MARKS = new Set(['\u064B', '\u064C', '\u064D']);
const SUKUN = '\u0652';
const SHADDAH = '\u0651';
const NOON = '\u0646';
const MEEM = '\u0645';
const BAA = 'ب';
const MADDAH = '\u0653';
const SUPERSCRIPT_ALEF = '\u0670';
const SMALL_HIGH_ROUNDED_ZERO = '\u06DF';
const WAW = '\u0648';
const ALEF_WITH_HAMZA_ABOVE = '\u0623';
const DAMMA = '\u064F';
// Une noun vocalisée n'est pas sakin, même sans espace avant la lettre suivante.
const NOON_VOWEL_MARK_RE = /[\u064B-\u0651\u0653-\u065F\u0670]/;

// Letters triggering Ikhfa after noon-sakin / tanween (15 letters)
const IKHFA_LETTERS = new Set([
  'ت','ث','ج','د','ذ','ز','س','ش','ص','ض','ط','ظ','ف','ق','ك',
]);
// Letters triggering Idgham with Ghunnah (يرملون subset with ghunnah)
const IDGHAM_GHUNNAH_LETTERS = new Set(['ي','ن','م','و']);

// Find the next non-space, non-diacritic Arabic letter from index `from`.
// Returns its index or -1 if none.
const ARABIC_LETTER_RE = /[\u0621-\u064A\u066E-\u06D3]/;
const findNextLetter = (chars: string[], from: number): number => {
  for (let k = from; k < chars.length; k++) {
    if (ARABIC_LETTER_RE.test(chars[k])) return k;
    // skip whitespace and diacritics
  }
  return -1;
};

const findPreviousLetter = (chars: string[], from: number): number => {
  for (let k = from; k >= 0; k--) {
    if (ARABIC_LETTER_RE.test(chars[k])) return k;
  }
  return -1;
};

/** Repère aussi la noun sakin non marquée, fréquente dans le rasm uthmani. */
const noonSakinContext = (chars: string[], noonIdx: number) => {
  const nextLetterIdx = findNextLetter(chars, noonIdx + 1);
  if (nextLetterIdx === -1) return null;
  let sukunIdx = -1;
  for (let k = noonIdx + 1; k < nextLetterIdx; k++) {
    if (NOON_VOWEL_MARK_RE.test(chars[k])) return null;
    if (chars[k] === SUKUN) sukunIdx = k;
  }
  return { nextLetterIdx, sukunIdx };
};

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#39;';
      default: return c;
    }
  });

export const applyAutoTajweed = (text: string): string => {
  if (!text) return '';

  const chars = Array.from(text);
  const colors: Array<string | null> = chars.map(() => null);

  const paint = (idx: number, color: string) => {
    if (idx >= 0 && idx < chars.length) colors[idx] = color;
  };

  // كَلَّآ devant hamza (marqueur \uE053) : alif et madda en rouge ; la ligature reste reliée.
  for (let i = 6; i < chars.length; i++) {
    if (chars[i] === '\uE053' && chars.slice(i - 6, i).join('') === '\u0643\u064E\u0644\u0651\u064E\u0627') {
      paint(i - 1, COLORS.madd);
      paint(i, COLORS.madd);
    }
  }

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const prev = chars[i - 1];
    const next = chars[i + 1];

    // Madd: maddah above or superscript alef → color this mark + carrying letter
    if (ch === MADDAH || ch === SUPERSCRIPT_ALEF) {
      paint(i - 1, COLORS.madd);
      paint(i, COLORS.madd);
      continue;
    }

    // The bundled riwayat may put a vowel before shaddah (نَّ / نَّ).
    // Resolve its carrying letter without normalizing or changing Quran text.
    if (ch === SHADDAH) {
      let carrier = i - 1;
      while (carrier >= 0 && /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/.test(chars[carrier])) carrier--;
      if (chars[carrier] === NOON || chars[carrier] === MEEM) {
        for (let k = carrier; k <= i; k++) paint(k, COLORS.ghunnah);
        continue;
      }
    }

    // Qalqalah: ق ط ب ج د followed by sukun
    if (QALQALAH_LETTERS.has(ch) && next === SUKUN) {
      paint(i, COLORS.qalqalah);
      paint(i + 1, COLORS.qalqalah);
      continue;
    }

    // Noon-sakin or tanween triggers: Iqlab / Ikhfa / Idgham-with-Ghunnah
    const isTanween = TANWEEN_MARKS.has(ch);
    const isNoonSakin = ch === SUKUN && prev === NOON;
    if (isTanween || isNoonSakin) {
      const triggerLetterIdx = isNoonSakin ? i - 1 : i - 1; // letter carrying the mark
      const nextLetterIdx = findNextLetter(chars, i + 1);
      if (nextLetterIdx !== -1) {
        const nextLetter = chars[nextLetterIdx];
        let color: string | null = null;
        if (nextLetter === BAA) color = COLORS.iqlab;
        else if (IDGHAM_GHUNNAH_LETTERS.has(nextLetter)) color = COLORS.idghamGhunnah;
        else if (nextLetter === 'ر' || nextLetter === 'ل') color = COLORS.silent;
        else if (IKHFA_LETTERS.has(nextLetter)) color = COLORS.ikhfa;
        if (color) {
          paint(triggerLetterIdx, color);
          paint(i, color);
          paint(nextLetterIdx, color);
        }
      }
      continue;
    }

    // Meem-sakin (مْ) : ikhfa shafawi devant ب (rouge), idgham shafawi devant م (violet)
    if (ch === SUKUN && prev === MEEM) {
      const nextLetterIdx = findNextLetter(chars, i + 1);
      if (nextLetterIdx !== -1) {
        const nextLetter = chars[nextLetterIdx];
        const color =
          nextLetter === BAA
            ? COLORS.ikhfa
            : nextLetter === MEEM
              ? COLORS.idghamGhunnah
              : null;
        if (color) {
          paint(i - 1, color);
          paint(i, color);
          paint(nextLetterIdx, color);
        }
      }
      continue;
    }

    // Hamzat wasl (ٱ) : non prononcée en liaison → gris, comme en Hafs
    if (ch === ALEF_WASLA) {
      paint(i, COLORS.silent);
      continue;
    }

    // Lam shamsiyyah : ال + lettre solaire → le lam n'est pas prononcé (gris)
    if (ch === LAM && (prev === ALEF || prev === ALEF_WASLA)) {
      const nextLetterIdx = findNextLetter(chars, i + 1);
      if (nextLetterIdx !== -1 && SUN_LETTERS.has(chars[nextLetterIdx])) {
        paint(i, COLORS.silent);
        if (chars[i + 1] === SUKUN) paint(i + 1, COLORS.silent);
      }
      continue;
    }
  }

  // Ne jamais séparer un signe coranique (harakat, petit zéro ۟, madd…) de sa
  // lettre porteuse : sur les navigateurs mobiles, un signe isolé dans un
  // autre <span> est dessiné seul, sous forme de cercle noir élargissant la
  // ligne. Chaque signe prend donc la couleur de sa lettre.
  for (let k = 1; k < chars.length; k++) {
    const isMark = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/.test(chars[k]);
    if (isMark && !/\s/.test(chars[k - 1])) colors[k] = colors[k - 1];
  }

  // Build HTML by grouping consecutive characters sharing the same color
  let html = '';
  let i = 0;
  while (i < chars.length) {
    const color = colors[i];
    if (!color) {
      html += escapeHtml(chars[i]);
      i++;
      continue;
    }
    let j = i;
    while (j < chars.length && colors[j] === color) j++;
    const segment = chars.slice(i, j).map(escapeHtml).join('');
    html += `<span style="color: ${color};">${segment}</span>`;
    i = j;
  }

  return html;
};