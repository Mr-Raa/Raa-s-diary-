import { segmentGraphemes } from './indicTransliteration';

export type PageSizeKey = 'a4' | 'letter';
export type PageOrientation = 'portrait' | 'landscape';

export interface SheetBankDefinition {
  key: 'upper-1' | 'upper-2' | 'lower-1' | 'lower-2' | 'digits' | 'gujarati' | 'gujarati-2' | 'hindi-1';
  label: string;
  chars: string[];
}

export const EXTENDED_SHEET_BANKS: SheetBankDefinition[] = [
  { key: 'upper-1', label: 'A–P Capitals', chars: 'ABCDEFGHIJKLMNOP'.split('') },
  { key: 'upper-2', label: 'Q–Z & Marks', chars: ['Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '.', ',', '!', '?', '-', ':'] },
  { key: 'lower-1', label: 'a–p Small', chars: 'abcdefghijklmnop'.split('') },
  { key: 'lower-2', label: 'q–z & Symbols', chars: ['q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z', "'", '"', '(', ')', '/', '&'] },
  { key: 'digits', label: '0–9 Digits', chars: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '=', '%', '@', '#', '*'] },
  { key: 'gujarati', label: 'ગુજરાતી ભાગ ૧ (અ–ઠ)', chars: ['અ', 'આ', 'ઇ', 'ઈ', 'ઉ', 'ઊ', 'ક', 'ખ', 'ગ', 'ઘ', 'ચ', 'છ', 'જ', 'ઝ', 'ટ', 'ઠ'] },
  { key: 'gujarati-2', label: 'ગુજરાતી ભાગ ૨ (ડ–લ)', chars: ['ડ', 'ઢ', 'ણ', 'ત', 'થ', 'દ', 'ધ', 'ન', 'પ', 'ફ', 'બ', 'ભ', 'મ', 'ય', 'ર', 'લ'] },
  { key: 'hindi-1', label: 'हिन्दी (अ–ठ)', chars: ['अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'क', 'ख', 'ग', 'घ', 'च', 'छ', 'ज', 'झ', 'ट', 'ठ'] },
];

export const PAGE_DIMENSIONS_MM: Record<PageSizeKey, Record<PageOrientation, [number, number]>> = {
  a4: {
    portrait: [210, 297],
    landscape: [297, 210],
  },
  letter: {
    portrait: [215.9, 279.4],
    landscape: [279.4, 215.9],
  },
};

export interface HandwritingCoverageStats {
  totalCaptured: number;
  uppercaseDone: number;
  uppercaseTotal: number;
  lowercaseDone: number;
  lowercaseTotal: number;
  digitsDone: number;
  digitsTotal: number;
  gujaratiDone: number;
  gujaratiTotal: number;
  hindiDone: number;
  hindiTotal: number;
  corePercent: number;
  hasSignature: boolean;
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
const DIGITS = '0123456789'.split('');
const GUJARATI_SAMPLE = 'અઆઇઈઉઊએઐઓઔકખગઘચછજઝટઠડઢણતથદધનપફબભમયરલવશષસહળ'.split('');
const HINDI_SAMPLE = 'अआइईउऊएऐओऔकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह'.split('');

export function computeHandwritingCoverage(
  capturedChars: string[],
  signatureKey = '__SIGNATURE__'
): HandwritingCoverageStats {
  const set = new Set(capturedChars.filter(Boolean));
  const hasSignature = set.has(signatureKey);
  const uppercaseDone = UPPER.filter((c) => set.has(c)).length;
  const lowercaseDone = LOWER.filter((c) => set.has(c)).length;
  const digitsDone = DIGITS.filter((c) => set.has(c)).length;
  const gujaratiDone = GUJARATI_SAMPLE.filter((c) => set.has(c)).length;
  const hindiDone = HINDI_SAMPLE.filter((c) => set.has(c)).length;

  const coreTotal = UPPER.length + LOWER.length + DIGITS.length;
  const coreDone = uppercaseDone + lowercaseDone + digitsDone;
  const totalCaptured = Array.from(set).filter((c) => c !== signatureKey).length;

  return {
    totalCaptured,
    uppercaseDone,
    uppercaseTotal: UPPER.length,
    lowercaseDone,
    lowercaseTotal: LOWER.length,
    digitsDone,
    digitsTotal: DIGITS.length,
    gujaratiDone,
    gujaratiTotal: GUJARATI_SAMPLE.length,
    hindiDone,
    hindiTotal: HINDI_SAMPLE.length,
    corePercent: Math.round((coreDone / coreTotal) * 100),
    hasSignature,
  };
}

/**
 * Pure deterministic word/grapheme wrapper + multi-page text splitter.
 * Ensures zero text clipping across arbitrarily long multi-page diary entries.
 */
export function wrapHandwritingLines(text: string, maxCharsPerLine: number): string[] {
  const limit = Math.max(12, Math.floor(maxCharsPerLine));
  const normalized = (text || '').replace(/\r\n/g, '\n');
  const rawParagraphs = normalized.split('\n');
  const allLines: string[] = [];

  for (const para of rawParagraphs) {
    const trimmedRight = para.replace(/\s+$/, '');
    if (!trimmedRight.trim()) {
      allLines.push('');
      continue;
    }

    const words = trimmedRight.split(/(\s+)/);
    let current = '';

    for (const token of words) {
      if (!token) continue;
      if (/^\s+$/.test(token)) {
        if (current.length + 1 <= limit) {
          current += ' ';
        }
        continue;
      }

      const tokenChars = segmentGraphemes(token);
      if (tokenChars.length > limit) {
        if (current.trim()) {
          allLines.push(current.trimEnd());
          current = '';
        }
        for (let i = 0; i < tokenChars.length; i += limit) {
          const slice = tokenChars.slice(i, i + limit).join('');
          if (i + limit < tokenChars.length) {
            allLines.push(slice);
          } else {
            current = slice;
          }
        }
        continue;
      }

      if (current.trim().length > 0 && segmentGraphemes(current).length + tokenChars.length > limit) {
        allLines.push(current.trimEnd());
        current = token;
      } else {
        current += token;
      }
    }

    if (current.trim().length > 0) {
      allLines.push(current.trimEnd());
    }
  }

  return allLines.length > 0 ? allLines : [''];
}

export function paginateHandwrittenText(params: {
  text: string;
  maxCharsPerLine: number;
  linesPerPage: number;
  headerReservedLines?: number;
}): string[][] {
  const linesPerPage = Math.max(4, Math.floor(params.linesPerPage));
  const firstPageCap = Math.max(3, linesPerPage - Math.max(0, params.headerReservedLines ?? 0));
  const wrapped = wrapHandwritingLines(params.text, params.maxCharsPerLine);

  const pages: string[][] = [];
  let cursor = 0;

  while (cursor < wrapped.length) {
    const cap = pages.length === 0 ? firstPageCap : linesPerPage;
    pages.push(wrapped.slice(cursor, cursor + cap));
    cursor += cap;
  }

  return pages.length > 0 ? pages : [['']];
}

export function sanitizePdfFilename(raw: string, fallback = 'mydayos-journal'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = cleaned || fallback;
  return `${base}.pdf`;
}

export function computeCanvasLayoutGeometry(params: {
  pageSize: PageSizeKey;
  orientation: PageOrientation;
  marginMm: number;
  fontSize: number;
  lineScale: number;
  showDateHeader: boolean;
}) {
  const [wMm, hMm] = PAGE_DIMENSIONS_MM[params.pageSize][params.orientation];
  const pxPerMm = 6; // Crisp high-DPI print canvas (~152 DPI) -> ~1260x1782 for A4
  const widthPx = Math.round(wMm * pxPerMm);
  const heightPx = Math.round(hMm * pxPerMm);
  const marginPx = Math.round(Math.min(Math.max(params.marginMm, 8), 40) * pxPerMm);
  const printableW = Math.max(240, widthPx - marginPx * 2);
  const headerOffsetPx = params.showDateHeader ? 96 : 24;
  const footerReservedPx = 68;
  const fontPx = Math.min(44, Math.max(16, params.fontSize * 1.15));
  const lineHeightPx = Math.round(Math.max(34, fontPx * 1.72 * Math.max(0.8, params.lineScale)));
  const usableHeight = Math.max(lineHeightPx * 4, heightPx - marginPx * 2 - headerOffsetPx - footerReservedPx);
  const linesPerPage = Math.max(5, Math.floor(usableHeight / lineHeightPx));
  const avgGlyphAdvancePx = Math.max(10, fontPx * 0.54);
  const maxCharsPerLine = Math.max(18, Math.floor((printableW - 24) / avgGlyphAdvancePx));

  return {
    widthMm: wMm,
    heightMm: hMm,
    widthPx,
    heightPx,
    marginPx,
    headerOffsetPx,
    fontPx,
    lineHeightPx,
    linesPerPage,
    maxCharsPerLine,
  };
}
