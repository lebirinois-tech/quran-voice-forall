// Apply basic Tajweed coloring to plain Arabic Quran text (Hafs, Warsh, Qalun).
// Colors are FROZEN — do not modify.
//
// Rules applied (identical for the three riwayat):
//  - Madd  (red    #DD0000): maddah ٓ (U+0653) or superscript alef ٰ (U+0670)
//  - Ghunnah (green #2AAD2A): shaddah ّ on noon/meem
//  - Qalqalah (blue #2E6ECB): ق ط ب ج د carrying sukun ْ
//  - Iqlab (orange #D4740C): noon-sakin or tanween followed by ب
//  - Ikhfa  (green  #2AAD2A): noon-sakin/tanween followed by one of
//      ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك — only the noon / tanween letter is
//      colored, the following letter stays black (printed Tajweed Mushaf)
//  - Idgham with Ghunnah: noon-sakin at a word end is gray (not pronounced)
//      and the ghunnah letter that follows (ي و, or ن م with shaddah) is green
//  - Ikhfa Shafawi (green #2AAD2A): meem-sakin followed by ب, meem only
//  - Silent (gray  #AAAAAA): letters carrying the small rounded zero
//
// The Medina rasm leaves the noon/meem sakin of ikhfa and idgham BARE (no
// sukun sign: يُنفِقُونَ, أُنزِلَ, مِن قَبْلِكَ); an explicit sukun marks izhar.
// Both forms are therefore recognised as sakin.
//
// Output is HTML with <span style="color: #xxxxxx;"> wrappers, safe for the
// DOMPurify sanitizer used in the Tajweed pipeline.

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
// Tanween classique + formes « successives » des corpus Warsh / Qaloun.
const TANWEEN_MARKS = new Set(['\u064B', '\u064C', '\u064D', '\u0656', '\u0657', '\u065E', '\u08F0', '\u08F1', '\u08F2']);
const SUKUN = '\u0652';
const SHADDAH = '\u0651';
const NOON = '\u0646';
const MEEM = '\u0645';
const BAA = 'ب';
const MADDAH = '\u0653';
const SUPERSCRIPT_ALEF = '\u0670';
const SMALL_HIGH_ROUNDED_ZERO = '\u06DF';
const SMALL_HIGH_MEEM = '\u06E2';
const SMALL_LOW_MEEM = '\u06ED';
const WAW = '\u0648';
const YA = '\u064A';
const ALEF_MAKSURA = '\u0649';
const DAMMA = '\u064F';
const KASRA = '\u0650';

const MARK_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08F2]/;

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
  }
  return -1;
};

/**
 * Noon / meem sakin : la lettre porte un sukun explicite ou reste nue (rasm de
 * Médine). Toute voyelle, shadda, signe d'arrêt ou numéro annule la règle.
 */
const sakinContext = (chars: string[], letterIdx: number) => {
  let crossesWord = false;
  for (let k = letterIdx + 1; k < chars.length; k++) {
    const c = chars[k];
    if (ARABIC_LETTER_RE.test(c)) return { nextLetterIdx: k, crossesWord };
    if (/\s/.test(c)) { crossesWord = true; continue; }
    if (c === SUKUN || c === SMALL_HIGH_MEEM || c === SMALL_LOW_MEEM || c === '\u200C' || c === '\u200F') continue;
    return null;
  }
  return null;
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

/** Mots voisins du même verset, quand le texte est rendu mot par mot (pages imprimées). */
export interface TajweedContext { before?: string; after?: string }

export const applyAutoTajweed = (text: string, context?: TajweedContext): string => {
  if (!text) return '';

  const beforeChars = context?.before ? [...Array.from(context.before), ' '] : [];
  const afterChars = context?.after ? [' ', ...Array.from(context.after)] : [];
  const ownChars = Array.from(text);
  const chars = [...beforeChars, ...ownChars, ...afterChars];
  const start = beforeChars.length;
  const end = start + ownChars.length;
  const colors: Array<string | null> = chars.map(() => null);

  const paint = (idx: number, color: string) => {
    if (idx >= 0 && idx < chars.length) colors[idx] = color;
  };
  const carrierOf = (idx: number) => {
    let k = idx - 1;
    while (k >= 0 && MARK_RE.test(chars[k])) k--;
    return k;
  };
  /** Colore la lettre sakin, ses signes et la lettre qui suit (sans les espaces). */
  const paintThrough = (from: number, to: number, color: string) => {
    for (let k = from; k <= to; k++) if (!/\s/.test(chars[k])) paint(k, color);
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

    // The bundled riwayat may put a vowel before shaddah (نَّ / نَّ).
    // Resolve its carrying letter without normalizing or changing Quran text.
    if (ch === SHADDAH) {
      const carrier = carrierOf(i);
      if (chars[carrier] === NOON || chars[carrier] === MEEM) {
        for (let k = carrier; k <= i; k++) paint(k, COLORS.ghunnah);
        continue;
      }
    }

    // Lettres non prononcées, signalées par le petit zéro rond. Hafs l'écrit
    // U+06DF (affiché via U+0652) ; Warsh et Qaloun l'écrivent U+0652. Un alif
    // n'a jamais de vrai sukun, et les lettres de madd (و après damma, ي après
    // kasra) n'en portent pas : le signe y marque donc une lettre muette.
    if ((ch === SUKUN || ch === SMALL_HIGH_ROUNDED_ZERO) && i >= 1) {
      const before = chars[i - 2];
      const isYa = prev === YA || prev === ALEF_MAKSURA;
      const silent =
        prev === ALEF ||
        (ch === SMALL_HIGH_ROUNDED_ZERO && (prev === WAW || isYa)) ||
        (prev === WAW && (before === DAMMA || (before === SMALL_HIGH_ROUNDED_ZERO && chars[i - 3] === ALEF))) ||
        (isYa && (before === KASRA || (before === SUKUN && chars[i - 3] === YA)));
      if (silent) {
        paint(i - 1, COLORS.silent);
        paint(i, COLORS.silent);
        continue;
      }
    }

    // Qalqalah: ق ط ب ج د followed by sukun
    if (QALQALAH_LETTERS.has(ch) && next === SUKUN) {
      paint(i, COLORS.qalqalah);
      paint(i + 1, COLORS.qalqalah);
      continue;
    }

    // Noon sakin (sukun explicite ou noon nue) : Iqlab / Ikhfa / Idgham.
    // Comme dans les Mushafs Tajweed imprimés, seule la lettre qui porte la
    // règle est colorée ; la lettre suivante reste noire, sauf le ي / و de
    // l'idgham, qui porte lui-même la ghunnah.
    if (ch === NOON) {
      const ctx = sakinContext(chars, i);
      if (ctx) {
        const nextLetter = chars[ctx.nextLetterIdx];
        let color: string | null = null;
        if (nextLetter === BAA) color = COLORS.iqlab;
        // L'idgham n'existe qu'entre deux mots (دُنْيَا, قِنْوَان : izhar).
        else if (IDGHAM_GHUNNAH_LETTERS.has(nextLetter)) {
          if (ctx.crossesWord) {
            color = COLORS.silent;
            if (nextLetter === YA || nextLetter === WAW) paint(ctx.nextLetterIdx, COLORS.idghamGhunnah);
          }
        }
        else if (nextLetter === 'ر' || nextLetter === 'ل') color = ctx.crossesWord ? COLORS.silent : null;
        else if (IKHFA_LETTERS.has(nextLetter)) color = COLORS.ikhfa;
        if (color) paintThrough(i, ctx.nextLetterIdx - 1, color);
      }
      continue;
    }

    // Meem sakin devant ب : ikhfa shafawi, seul le meem est coloré. Devant م,
    // la ghunnah est portée par le meem à shadda qui suit (règle ci-dessus).
    if (ch === MEEM) {
      const ctx = sakinContext(chars, i);
      if (ctx && chars[ctx.nextLetterIdx] === BAA) paintThrough(i, ctx.nextLetterIdx - 1, COLORS.ghunnah);
      continue;
    }

    // Tanween : Iqlab / Ikhfa / Idgham. Warsh et Qaloun notent l'iqlab du
    // tanween par une voyelle simple suivie du petit meem.
    const isTanween = TANWEEN_MARKS.has(ch);
    const isIqlabMeem = (ch === SMALL_HIGH_MEEM || ch === SMALL_LOW_MEEM) && prev !== NOON && !TANWEEN_MARKS.has(prev);
    if (isTanween || isIqlabMeem) {
      let nextLetterIdx = findNextLetter(chars, i + 1);
      // L'alif (ou ى) de soutien du tanween fath n'est pas une lettre prononcée.
      if (nextLetterIdx !== -1 && (chars[nextLetterIdx] === ALEF || chars[nextLetterIdx] === ALEF_MAKSURA)
        && !chars.slice(i + 1, nextLetterIdx).some((c) => /\s/.test(c))) {
        const after = chars[nextLetterIdx + 1];
        if (after === undefined || !/[\u064B-\u0652\u0670]/.test(after)) nextLetterIdx = findNextLetter(chars, nextLetterIdx + 1);
      }
      if (nextLetterIdx !== -1) {
        const nextLetter = chars[nextLetterIdx];
        if (nextLetter === BAA) {
          paint(carrierOf(i), COLORS.iqlab);
          paint(i, COLORS.iqlab);
        } else if (isIqlabMeem) {
          // rien : le petit meem seul ne porte pas d'autre règle
        } else if (nextLetter === YA || nextLetter === WAW) {
          paint(nextLetterIdx, COLORS.idghamGhunnah);
        } else if (IKHFA_LETTERS.has(nextLetter)) {
          paint(carrierOf(i), COLORS.ikhfa);
          paint(i, COLORS.ikhfa);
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
    if (MARK_RE.test(chars[k]) && !/\s/.test(chars[k - 1])) colors[k] = colors[k - 1];
  }

  // Build HTML by grouping consecutive characters sharing the same color
  let html = '';
  let i = start;
  while (i < end) {
    const color = colors[i];
    if (!color) {
      html += escapeHtml(chars[i]);
      i++;
      continue;
    }
    let j = i;
    while (j < end && colors[j] === color) j++;
    const segment = chars.slice(i, j).map(escapeHtml).join('');
    html += `<span style="color: ${color};">${segment}</span>`;
    i = j;
  }

  return html;
};
