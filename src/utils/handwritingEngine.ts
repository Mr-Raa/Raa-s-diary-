import { isIndicChar, segmentGraphemes } from './indicTransliteration';

export type ExportPreset = 'a4' | 'story' | 'polaroid';

export interface GlyphRecord {
  char: string;
  dataUrl: string;
  aspect: number;
  updatedAt: string;
  source: 'draw' | 'photo';
}

export interface HandwritingCalibrationProfile {
  inkColor: string;
  slantDeg: number;
  letterSpacing: number;
  lineScale: number;
  thumbUrl?: string;
}

export const LATIN_UPPER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const LATIN_LOWER_CHARS = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const DIGIT_PUNCT_CHARS = '0123456789.,!?-\':'.split('');
export const GUJARATI_CORE_CHARS = [
  'અ', 'આ', 'ઇ', 'ઈ', 'ઉ', 'ઊ', 'એ', 'ઓ',
  'ક', 'ખ', 'ગ', 'ઘ', 'ચ', 'છ', 'જ', 'ઝ',
  'ટ', 'ઠ', 'ડ', 'ઢ', 'ણ', 'ત', 'થ', 'દ',
  'ધ', 'ન', 'પ', 'ફ', 'બ', 'ભ', 'મ', 'ય',
  'ર', 'લ', 'વ', 'શ', 'ષ', 'સ', 'હ', 'ળ',
];
export const HINDI_CORE_CHARS = [
  'अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ए', 'ओ',
  'क', 'ख', 'ग', 'घ', 'च', 'छ', 'ज', 'झ',
  'ट', 'ठ', 'ड', 'ढ', 'ण', 'त', 'थ', 'द',
  'ध', 'न', 'प', 'फ', 'ब', 'भ', 'म', 'य',
  'र', 'ल', 'व', 'श', 'ष', 'स', 'ह',
];

export const HANDWRITING_GUIDE_CHARS = [
  'A', 'B', 'C', 'D',
  'E', 'F', 'G', 'H',
  'I', 'J', 'K', 'L',
  'M', 'N', 'O', 'P',
];

export interface SheetDimensions {
  width: number;
  height: number;
  marginX: number;
  headerHeight: number;
  lineHeight: number;
  footerHeight: number;
  fontSize: number;
  title: string;
}

/**
 * Computes canvas geometry & typography spacing for supported export targets.
 */
export function computeExportDimensions(preset: ExportPreset): SheetDimensions {
  switch (preset) {
    case 'story':
      return {
        width: 1080,
        height: 1920,
        marginX: 94,
        headerHeight: 270,
        lineHeight: 56,
        footerHeight: 120,
        fontSize: 34,
        title: 'Story 9:16',
      };
    case 'polaroid':
      return {
        width: 900,
        height: 1080,
        marginX: 74,
        headerHeight: 162,
        lineHeight: 44,
        footerHeight: 108,
        fontSize: 28,
        title: 'Polaroid Card',
      };
    case 'a4':
    default:
      return {
        width: 960,
        height: 1280,
        marginX: 84,
        headerHeight: 184,
        lineHeight: 48,
        footerHeight: 80,
        fontSize: 30,
        title: 'A4 Notebook',
      };
  }
}

/**
 * Trims alpha canvas pixels cleanly to find exact ink bounds (+2px safe pad).
 */
export function findInkTrimBounds(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  alphaThreshold = 20
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a > alphaThreshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  return {
    minX: Math.max(0, minX - 2),
    minY: Math.max(0, minY - 2),
    maxX: Math.min(width - 1, maxX + 2),
    maxY: Math.min(height - 1, maxY + 2),
  };
}

/**
 * Divides a guided calibration grid image into inset cell rectangles
 * so printed borders are automatically ignored.
 */
export function computeGridCells(
  width: number,
  height: number,
  cols = 4,
  rows = 4,
  insetRatio = 0.14
): Array<{ index: number; x: number; y: number; w: number; h: number }> {
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);
  const clampedInset = Math.min(0.4, Math.max(0, insetRatio));
  const cellW = width / safeCols;
  const cellH = height / safeRows;
  const padX = cellW * clampedInset;
  const padY = cellH * clampedInset;

  const cells: Array<{ index: number; x: number; y: number; w: number; h: number }> = [];
  let idx = 0;
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      cells.push({
        index: idx++,
        x: Math.round(c * cellW + padX),
        y: Math.round(r * cellH + padY),
        w: Math.max(4, Math.round(cellW - padX * 2)),
        h: Math.max(4, Math.round(cellH - padY * 2)),
      });
    }
  }
  return cells;
}

/**
 * Cleans up raw speech-to-text transcripts into natural diary paragraphs
 * with clean sentence casing, trimmed filler spacing, and end punctuation.
 */
export function formatVoiceTranscriptSmart(raw: string): string {
  const normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return '';

  const paragraphs = normalized.split(/\n+/).map((para) => {
    let clean = para.trim();
    if (!clean) return '';

    // Normalize spacing around punctuation
    clean = clean
      .replace(/\s+([.,!?;:])/g, '$1')
      .replace(/([.,!?])([A-Za-z\u0A80-\u0AFF])/g, '$1 $2');

    // Fix standalone lowercase English 'i'
    clean = clean.replace(/(^|\s)i(\s|['’])/g, '$1I$2');

    // Capitalize start and letters after terminal punctuation
    clean = clean.replace(/(^[a-z]|(?:[.!?]\s+)[a-z])/g, (m) => m.toUpperCase());

    if (!/[.!?।]$/.test(clean)) {
      clean += '.';
    }
    return clean;
  });

  return paragraphs.filter(Boolean).join('\n\n');
}

/**
 * Deterministic micro-variation per character index so natural ink wobble
 * stays consistent across re-renders without flicker.
 */
export function deterministicCharJitter(
  index: number,
  slantDeg = -4
): { rotDeg: number; dy: number; scale: number } {
  const seed = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
  const frac1 = seed - Math.floor(seed);
  const seed2 = Math.cos(index * 4.898 + 13.7) * 9137.13;
  const frac2 = seed2 - Math.floor(seed2);

  return {
    rotDeg: slantDeg * 0.35 + (frac1 - 0.5) * 3.4,
    dy: (frac2 - 0.5) * 2.6,
    scale: 0.96 + frac1 * 0.08,
  };
}

/**
 * Simple fallback line wrapper used in non-Canvas previews and tests.
 */
export function wrapHandwrittenText(text: string, maxCharsPerLine: number): string[] {
  const limit = Math.max(8, maxCharsPerLine);
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current += ' ' + word;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Parses hex (`#1e3a8a`) or `rgb(r, g, b)` strings cleanly into RGB components.
 */
export function parseInkColorRgb(color: string): [number, number, number] {
  const rgbMatch = color.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
  if (rgbMatch) {
    return [
      Math.min(255, Math.max(0, Number(rgbMatch[1]))),
      Math.min(255, Math.max(0, Number(rgbMatch[2]))),
      Math.min(255, Math.max(0, Number(rgbMatch[3]))),
    ];
  }
  const hex = color.replace('#', '').trim();
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [22, 34, 68];
}

// ---------------------------------------------------------------------------
// IndexedDB Glyph Store (Graceful localStorage fallback if IDB unavailable)
// ---------------------------------------------------------------------------

const DB_NAME = 'raa_handwriting_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'glyphs';
const LS_FALLBACK_KEY = 'raas_hw_glyph_fallback_v1';

function openGlyphDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'char' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLsFallback(): Record<string, GlyphRecord> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as Record<string, GlyphRecord>) : {};
  } catch {
    return {};
  }
}

function writeLsFallback(map: Record<string, GlyphRecord>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota overflow on fallback
  }
}

export async function saveHandwritingGlyph(record: GlyphRecord): Promise<void> {
  return saveHandwritingGlyphBatch([record]);
}

export async function saveHandwritingGlyphBatch(records: GlyphRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openGlyphDb();
  if (!db) {
    const current = readLsFallback();
    for (const r of records) current[r.char] = r;
    writeLsFallback(current);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const r of records) {
        store.put(r);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadHandwritingGlyphMap(): Promise<Record<string, GlyphRecord>> {
  const db = await openGlyphDb();
  if (!db) return readLsFallback();

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as GlyphRecord[];
        const map: Record<string, GlyphRecord> = {};
        for (const item of list) {
          if (item?.char && item?.dataUrl) {
            map[item.char] = item;
          }
        }
        resolve(map);
      };
      req.onerror = () => resolve(readLsFallback());
    } catch {
      resolve(readLsFallback());
    }
  });
}

export async function deleteHandwritingGlyph(char: string): Promise<void> {
  const db = await openGlyphDb();
  if (!db) {
    const current = readLsFallback();
    delete current[char];
    writeLsFallback(current);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(char);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllHandwritingGlyphs(): Promise<void> {
  const db = await openGlyphDb();
  if (!db) {
    writeLsFallback({});
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ---------------------------------------------------------------------------
// Browser Ink Extraction, Photo Auto-Slicer & Hybrid Canvas Ink Renderer
// ---------------------------------------------------------------------------

/**
 * Extracts a crisp transparent ink glyph PNG from a canvas drawn by the user
 * or sliced from a photo. White/light paper background becomes transparent.
 */
export function extractInkGlyphFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  options?: { isPhotoPaper?: boolean; tintColor?: string }
): { dataUrl: string; aspect: number } | null {
  if (typeof document === 'undefined') return null;
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx || w === 0 || h === 0) return null;

  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const isPhoto = Boolean(options?.isPhotoPaper);
  const tint = options?.tintColor ? parseInkColorRgb(options.tintColor) : null;

  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const a = px[i + 3];

    if (isPhoto) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      // Treat bright/neutral paper pixels as transparent
      if (luma > 195 && spread < 42) {
        px[i + 3] = 0;
        continue;
      }
      const inkAlpha = Math.min(255, Math.max(0, Math.round((205 - luma) * 2.8)));
      if (inkAlpha < 18) {
        px[i + 3] = 0;
        continue;
      }
      px[i] = tint ? tint[0] : r;
      px[i + 1] = tint ? tint[1] : g;
      px[i + 2] = tint ? tint[2] : b;
      px[i + 3] = inkAlpha;
    } else if (a > 12 && tint) {
      px[i] = tint[0];
      px[i + 1] = tint[1];
      px[i + 2] = tint[2];
    }
  }

  const bounds = findInkTrimBounds(px, w, h, 24);
  if (!bounds) return null;

  const cropW = bounds.maxX - bounds.minX + 1;
  const cropH = bounds.maxY - bounds.minY + 1;
  // Require meaningful stroke mass (> 3px both axes)
  if (cropW < 3 || cropH < 3) return null;

  ctx.putImageData(img, 0, 0);

  const trimCanvas = document.createElement('canvas');
  trimCanvas.width = cropW;
  trimCanvas.height = cropH;
  const trimCtx = trimCanvas.getContext('2d');
  if (!trimCtx) return null;

  trimCtx.drawImage(sourceCanvas, bounds.minX, bounds.minY, cropW, cropH, 0, 0, cropW, cropH);

  return {
    dataUrl: trimCanvas.toDataURL('image/png'),
    aspect: Number((cropW / Math.max(1, cropH)).toFixed(3)),
  };
}

/**
 * Slices a user photo of a 4x4 handwriting calibration sheet into up to 16
 * cropped transparent pen glyphs stored directly in IndexedDB.
 */
export async function sliceGuidedSheetPhoto(
  file: File,
  chars = HANDWRITING_GUIDE_CHARS,
  tintColor?: string
): Promise<GlyphRecord[]> {
  if (typeof document === 'undefined') return [];

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const targetW = 1000;
  const targetH = Math.max(600, Math.round((img.height / Math.max(1, img.width)) * targetW));
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = targetW;
  fullCanvas.height = targetH;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) return [];
  fullCtx.drawImage(img, 0, 0, targetW, targetH);

  // If image matches our tall sheet aspect, inset top header (~16%) else grid spans height
  const headerSkip = targetH > targetW ? Math.round(targetH * 0.16) : 0;
  const gridHeight = Math.max(200, targetH - headerSkip - Math.round(targetH * 0.04));
  const cells = computeGridCells(targetW, gridHeight, 4, 4, 0.15);

  const records: GlyphRecord[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < Math.min(cells.length, chars.length); i++) {
    const cell = cells[i];
    const cellCanvas = document.createElement('canvas');
    cellCanvas.width = cell.w;
    cellCanvas.height = cell.h;
    const cellCtx = cellCanvas.getContext('2d');
    if (!cellCtx) continue;

    cellCtx.drawImage(
      fullCanvas,
      cell.x,
      headerSkip + cell.y,
      cell.w,
      cell.h,
      0,
      0,
      cell.w,
      cell.h
    );

    const extracted = extractInkGlyphFromCanvas(cellCanvas, {
      isPhotoPaper: true,
      tintColor,
    });
    if (extracted) {
      records.push({
        char: chars[i],
        dataUrl: extracted.dataUrl,
        aspect: extracted.aspect,
        updatedAt: nowIso,
        source: 'photo',
      });
    }
  }

  return records;
}

/**
 * Generates an A4-proportioned printable calibration sheet PNG with 16 guide boxes.
 */
export function generatePrintableGuideSheetPng(chars = HANDWRITING_GUIDE_CHARS): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1500;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1200, 1500);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText("Raa's Diary — Own Handwriting 4x4 Sheet", 60, 78);

  ctx.fillStyle = '#475569';
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText(
    'Write each letter cleanly inside its box with dark pen on white paper, then upload photo.',
    60,
    118
  );

  const startY = 240;
  const gridH = 1200;
  const cells = computeGridCells(1200, gridH, 4, 4, 0.06);

  cells.forEach((cell, idx) => {
    const y = startY + cell.y;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(cell.x, y, cell.w, cell.h);

    // Subtle baseline guide
    ctx.strokeStyle = '#e2e8f0';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(cell.x + 14, y + cell.h * 0.72);
    ctx.lineTo(cell.x + cell.w - 14, y + cell.h * 0.72);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(chars[idx] || '', cell.x + 16, y + 32);
  });

  return canvas.toDataURL('image/png');
}

/**
 * Converts normalized [ymin, xmin, ymax, xmax] (0..1000) Gemini Vision boxes
 * into clamped pixel rectangles on the target image canvas.
 */
export function normalizeBox2dToPixels(
  box2d: [number, number, number, number],
  imgWidth: number,
  imgHeight: number,
  padPx = 4
): { x: number; y: number; w: number; h: number } | null {
  if (imgWidth <= 0 || imgHeight <= 0 || box2d.length !== 4) return null;
  const [ymin, xmin, ymax, xmax] = box2d.map((n) => Math.max(0, Math.min(1000, Number(n) || 0)));
  if (ymax <= ymin || xmax <= xmin) return null;

  const x = Math.max(0, Math.floor((xmin / 1000) * imgWidth) - padPx);
  const y = Math.max(0, Math.floor((ymin / 1000) * imgHeight) - padPx);
  const x2 = Math.min(imgWidth, Math.ceil((xmax / 1000) * imgWidth) + padPx);
  const y2 = Math.min(imgHeight, Math.ceil((ymax / 1000) * imgHeight) + padPx);
  const w = x2 - x;
  const h = y2 - y;
  if (w < 6 || h < 6) return null;
  return { x, y, w, h };
}

/**
 * Pure row/column ink-density detector: slices horizontal text lines and
 * isolates discrete handwritten character/stroke bounding boxes offline.
 */
export function detectInkLineBandsAndBoxes(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  maxBoxes = 32
): Array<{ x: number; y: number; w: number; h: number }> {
  if (width < 12 || height < 12 || rgba.length < width * height * 4) return [];

  const isInkAt = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    const a = rgba[idx + 3];
    if (a < 25) return false;
    const luma = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    return luma < 175;
  };

  const rowCounts = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    let count = 0;
    for (let x = 0; x < width; x++) {
      if (isInkAt(x, y)) count++;
    }
    rowCounts[y] = count;
  }

  const minRowInk = Math.max(2, Math.floor(width * 0.008));
  const rowBands: Array<{ y1: number; y2: number }> = [];
  let inBand = false;
  let bandStart = 0;
  let gapRows = 0;

  for (let y = 0; y < height; y++) {
    if (rowCounts[y] >= minRowInk) {
      if (!inBand) {
        inBand = true;
        bandStart = y;
      }
      gapRows = 0;
    } else if (inBand) {
      gapRows++;
      if (gapRows > 3) {
        const y2 = y - gapRows;
        if (y2 - bandStart >= 5) {
          rowBands.push({ y1: bandStart, y2 });
        }
        inBand = false;
      }
    }
  }
  if (inBand) {
    const y2 = height - 1;
    if (y2 - bandStart >= 5) rowBands.push({ y1: bandStart, y2 });
  }

  const boxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const band of rowBands) {
    if (boxes.length >= maxBoxes) break;
    const colCounts = new Int32Array(width);
    for (let x = 0; x < width; x++) {
      let c = 0;
      for (let y = band.y1; y <= band.y2; y++) {
        if (isInkAt(x, y)) c++;
      }
      colCounts[x] = c;
    }

    let inCol = false;
    let colStart = 0;
    let gapCols = 0;
    for (let x = 0; x < width; x++) {
      if (colCounts[x] > 0) {
        if (!inCol) {
          inCol = true;
          colStart = x;
        }
        gapCols = 0;
      } else if (inCol) {
        gapCols++;
        if (gapCols > 2) {
          const x2 = x - gapCols;
          const bw = x2 - colStart + 1;
          const bh = band.y2 - band.y1 + 1;
          if (bw >= 4 && bw <= bh * 2.6 && boxes.length < maxBoxes) {
            boxes.push({
              x: Math.max(0, colStart - 2),
              y: Math.max(0, band.y1 - 2),
              w: Math.min(width - Math.max(0, colStart - 2), bw + 4),
              h: Math.min(height - Math.max(0, band.y1 - 2), bh + 4),
            });
          }
          inCol = false;
        }
      }
    }
    if (inCol && boxes.length < maxBoxes) {
      const bw = width - colStart;
      const bh = band.y2 - band.y1 + 1;
      if (bw >= 4 && bw <= bh * 2.6) {
        boxes.push({
          x: Math.max(0, colStart - 2),
          y: Math.max(0, band.y1 - 2),
          w: Math.min(width - Math.max(0, colStart - 2), bw + 2),
          h: Math.min(height - Math.max(0, band.y1 - 2), bh + 4),
        });
      }
    }
  }

  return boxes;
}

async function loadPhotoToCanvas(file: File, maxDim = 1200): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') return null;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height));
  const w = Math.max(32, Math.round(img.width * scale));
  const h = Math.max(32, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

export async function extractGlyphsFromDetectedBoxes(
  file: File,
  detections: Array<{ char: string; box2d: [number, number, number, number] }>,
  tintColor?: string
): Promise<GlyphRecord[]> {
  const fullCanvas = await loadPhotoToCanvas(file, 1400);
  if (!fullCanvas) return [];

  const records: GlyphRecord[] = [];
  const seenChars = new Set<string>();
  const nowIso = new Date().toISOString();

  for (const det of detections) {
    const cleanChar = (det.char || '').trim();
    if (!cleanChar || seenChars.has(cleanChar)) continue;
    const rect = normalizeBox2dToPixels(det.box2d, fullCanvas.width, fullCanvas.height, 4);
    if (!rect) continue;

    const crop = document.createElement('canvas');
    crop.width = rect.w;
    crop.height = rect.h;
    const cropCtx = crop.getContext('2d');
    if (!cropCtx) continue;
    cropCtx.drawImage(fullCanvas, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);

    const extracted = extractInkGlyphFromCanvas(crop, {
      isPhotoPaper: true,
      tintColor,
    });
    if (extracted) {
      seenChars.add(cleanChar);
      records.push({
        char: cleanChar,
        dataUrl: extracted.dataUrl,
        aspect: extracted.aspect,
        updatedAt: nowIso,
        source: 'photo',
      });
    }
  }
  return records;
}

export async function segmentOfflinePhotoCutouts(
  file: File,
  tintColor?: string,
  maxCutouts = 24
): Promise<Array<{ id: string; dataUrl: string; aspect: number }>> {
  const fullCanvas = await loadPhotoToCanvas(file, 1100);
  if (!fullCanvas) return [];
  const ctx = fullCanvas.getContext('2d');
  if (!ctx) return [];

  const imgData = ctx.getImageData(0, 0, fullCanvas.width, fullCanvas.height);
  const boxes = detectInkLineBandsAndBoxes(imgData.data, fullCanvas.width, fullCanvas.height, maxCutouts * 2);
  const cutouts: Array<{ id: string; dataUrl: string; aspect: number }> = [];

  for (let i = 0; i < boxes.length && cutouts.length < maxCutouts; i++) {
    const b = boxes[i];
    const crop = document.createElement('canvas');
    crop.width = b.w;
    crop.height = b.h;
    const cropCtx = crop.getContext('2d');
    if (!cropCtx) continue;
    cropCtx.drawImage(fullCanvas, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
    const extracted = extractInkGlyphFromCanvas(crop, {
      isPhotoPaper: true,
      tintColor,
    });
    if (extracted) {
      cutouts.push({
        id: `cut_${i}`,
        dataUrl: extracted.dataUrl,
        aspect: extracted.aspect,
      });
    }
  }
  return cutouts;
}

/**
 * Extracts dominant pen ink RGB & slant angle from any casual handwritten photo.
 */
export function extractProfileFromCasualPhoto(
  file: File
): Promise<{ inkColor: string; slantDeg: number; thumbUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 140;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            inkColor: '#1e3a8a',
            slantDeg: -4,
            thumbUrl: String(reader.result),
          });
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const px = ctx.getImageData(0, 0, size, size).data;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let darkCount = 0;
        let leftMass = 0;
        let rightMass = 0;

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const r = px[idx];
            const g = px[idx + 1];
            const b = px[idx + 2];
            const luma = 0.299 * r + 0.587 * g + 0.114 * b;
            if (luma < 140) {
              rSum += r;
              gSum += g;
              bSum += b;
              darkCount++;
              if (x < size / 2) leftMass++;
              else rightMass++;
            }
          }
        }

        const inkColor =
          darkCount > 25
            ? `rgb(${Math.round(rSum / darkCount)}, ${Math.round(gSum / darkCount)}, ${Math.round(bSum / darkCount)})`
            : '#1e3a8a';

        const ratio = (rightMass - leftMass) / Math.max(1, darkCount);
        const slantDeg = Math.max(-7, Math.min(4, Math.round(ratio * 10 - 2)));

        resolve({
          inkColor,
          slantDeg,
          thumbUrl: String(reader.result),
        });
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const SIGNATURE_GLYPH_KEY = '__SIGNATURE__';

export type SealStampStyle = 'none' | 'crest' | 'wax' | 'nib';

/**
 * Pure step progression helper for Ink Replay animation.
 */
export function computeRevealStep(current: number, total: number, batchSize = 3): number {
  const safeTotal = Math.max(0, Math.round(total));
  if (safeTotal === 0) return 0;
  const safeStep = Math.max(1, Math.round(batchSize));
  return Math.min(safeTotal, Math.max(0, Math.round(current)) + safeStep);
}

export interface DocumentAuthenticityOptions {
  enabled: boolean;
  preparedBy: string;
  documentId: string;
  creationDate: string;
  showDisclosure?: boolean;
  disclosureText?: string;
  /** Always leaves signature blank so the owner signs physically with a pen after printing */
  blankPhysicalSignature?: boolean;
  verificationHashPrefix?: string;
}

export interface RenderHandwrittenSheetOptions {
  text: string;
  dateLabel: string;
  moodLabel?: string;
  titleLabel?: string;
  paperStyle: string;
  preset: ExportPreset;
  profile: HandwritingCalibrationProfile;
  glyphMap: Record<string, GlyphRecord>;
  maxVisibleChars?: number;
  sealStyle?: SealStampStyle;
  authenticity?: DocumentAuthenticityOptions;
}

const imageElementCache = new Map<string, HTMLImageElement>();

async function preloadGlyphImages(
  glyphMap: Record<string, GlyphRecord>
): Promise<Map<string, HTMLImageElement>> {
  const loaded = new Map<string, HTMLImageElement>();
  const entries = Object.entries(glyphMap);
  await Promise.all(
    entries.map(
      ([char, record]) =>
        new Promise<void>((resolve) => {
          const cached = imageElementCache.get(record.dataUrl);
          if (cached && cached.complete) {
            loaded.set(char, cached);
            resolve();
            return;
          }
          const img = new Image();
          img.onload = () => {
            imageElementCache.set(record.dataUrl, img);
            loaded.set(char, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = record.dataUrl;
        })
    )
  );
  return loaded;
}

const PAPER_PALETTES: Record<
  string,
  { bg: string; rule: string; margin: string; headerInk: string; isDark?: boolean }
> = {
  cream: {
    bg: '#f7f2e7',
    rule: 'rgba(139, 108, 70, 0.16)',
    margin: 'rgba(190, 90, 90, 0.24)',
    headerInk: '#5c4b37',
  },
  grid: {
    bg: '#ffffff',
    rule: 'rgba(59, 130, 246, 0.14)',
    margin: 'rgba(59, 130, 246, 0.2)',
    headerInk: '#334155',
  },
  obsidian: {
    bg: '#0b101b',
    rule: 'rgba(255, 255, 255, 0.08)',
    margin: 'rgba(125, 211, 252, 0.22)',
    headerInk: '#cbd5e1',
    isDark: true,
  },
  vintage: {
    bg: '#f1e5ce',
    rule: 'rgba(120, 86, 46, 0.19)',
    margin: 'rgba(166, 75, 58, 0.24)',
    headerInk: '#4e3b28',
  },
  blossom: {
    bg: '#fff4f6',
    rule: 'rgba(244, 114, 182, 0.16)',
    margin: 'rgba(225, 29, 72, 0.2)',
    headerInk: '#6b3348',
  },
  white: {
    bg: '#ffffff',
    rule: 'rgba(30, 64, 175, 0.11)',
    margin: 'rgba(225, 29, 72, 0.2)',
    headerInk: '#1e293b',
  },
};

/**
 * Renders the user's diary entry onto an HTMLCanvasElement using BOTH:
 * 1) Real extracted/drawn transparent ink glyphs from IndexedDB (`glyphMap`)
 * 2) Calibrated natural pen cursive fallback for uncaptured characters
 */
export async function renderHandwrittenSheetToCanvas(
  canvas: HTMLCanvasElement,
  opts: RenderHandwrittenSheetOptions
): Promise<{ renderedGlyphCount: number; fallbackCharCount: number }> {
  const dims = computeExportDimensions(opts.preset);
  canvas.width = dims.width;
  canvas.height = dims.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { renderedGlyphCount: 0, fallbackCharCount: 0 };

  const palette = PAPER_PALETTES[opts.paperStyle] || PAPER_PALETTES.white;
  const loadedGlyphs = await preloadGlyphImages(opts.glyphMap);

  // Paper Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, dims.width, dims.height);

  // Subtle paper vignette / border on Polaroid & Story
  if (opts.preset === 'polaroid') {
    ctx.strokeStyle = palette.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, dims.width - 24, dims.height - 24);
  }

  // Ruled or Grid Lines
  const contentTop = dims.headerHeight;
  const contentBottom = dims.height - dims.footerHeight;
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1.3;

  for (let y = contentTop + dims.lineHeight; y <= contentBottom; y += dims.lineHeight) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(dims.width, y);
    ctx.stroke();
  }

  if (opts.paperStyle === 'grid') {
    for (let x = dims.marginX; x < dims.width; x += dims.lineHeight) {
      ctx.beginPath();
      ctx.moveTo(x, contentTop);
      ctx.lineTo(x, contentBottom);
      ctx.stroke();
    }
  } else {
    // Classic vertical notebook margin rule
    ctx.strokeStyle = palette.margin;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(dims.marginX - 20, 0);
    ctx.lineTo(dims.marginX - 20, dims.height);
    ctx.stroke();
  }

  // Header Typography
  ctx.fillStyle = palette.headerInk;
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(opts.dateLabel, dims.marginX, Math.round(dims.headerHeight * 0.44));

  ctx.font = 'italic 30px "Caveat", "Segoe Script", cursive';
  ctx.fillStyle = palette.isDark ? '#e2e8f0' : opts.profile.inkColor || '#1e3a8a';
  const titleText = opts.titleLabel || "Raa's Personal Diary";
  ctx.fillText(titleText, dims.marginX, Math.round(dims.headerHeight * 0.72));

  if (opts.moodLabel) {
    ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = palette.headerInk;
    ctx.globalAlpha = 0.72;
    ctx.fillText(opts.moodLabel.toUpperCase(), dims.marginX, Math.round(dims.headerHeight * 0.88));
    ctx.globalAlpha = 1;
  }

  // Fallback ink color adapted if obsidian paper uses very dark ink
  const fallbackInkColor = palette.isDark ? '#bae6fd' : opts.profile.inkColor || '#1e3a8a';
  const fontSize = Math.round(dims.fontSize * (opts.profile.lineScale || 1));
  const fallbackFont = `italic ${fontSize}px "Caveat", "Bradley Hand", "Segoe Script", cursive`;
  const indicFallbackFont = `500 ${Math.round(fontSize * 0.88)}px "Noto Sans Gujarati", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Bengali", "Nirmala UI", "Shruti", sans-serif`;
  const fontForCluster = (cluster: string): string => (isIndicChar(cluster) ? indicFallbackFont : fallbackFont);
  const maxLineWidth = dims.width - dims.marginX * 1.65;

  const resolveGlyph = (ch: string): { img: HTMLImageElement; aspect: number } | null => {
    const exactImg = loadedGlyphs.get(ch);
    if (exactImg && opts.glyphMap[ch]) {
      return { img: exactImg, aspect: opts.glyphMap[ch].aspect || 0.7 };
    }
    const lower = ch.toLowerCase();
    const upper = ch.toUpperCase();
    if (lower !== ch && loadedGlyphs.get(lower) && opts.glyphMap[lower]) {
      return { img: loadedGlyphs.get(lower)!, aspect: opts.glyphMap[lower].aspect || 0.7 };
    }
    if (upper !== ch && loadedGlyphs.get(upper) && opts.glyphMap[upper]) {
      return { img: loadedGlyphs.get(upper)!, aspect: (opts.glyphMap[upper].aspect || 0.7) * 0.82 };
    }
    return null;
  };

  ctx.font = fallbackFont;

  const measureCharAdvance = (ch: string): number => {
    if (ch === ' ') return fontSize * 0.34;
    const g = resolveGlyph(ch);
    const spacing = (opts.profile.letterSpacing || 0.4) * 1.4;
    if (g) {
      const targetH = fontSize * (ch === ch.toUpperCase() && ch !== ch.toLowerCase() ? 0.92 : 0.74);
      return Math.max(fontSize * 0.32, targetH * g.aspect + spacing + 1.5);
    }
    ctx.font = fontForCluster(ch);
    return ctx.measureText(ch).width + spacing;
  };

  const measureWordAdvance = (word: string): number => {
    let w = 0;
    for (const ch of segmentGraphemes(word)) {
      w += measureCharAdvance(ch);
    }
    return w;
  };

  // Word-wrap body text accurately using real glyph + fallback advance widths
  const bodyText = (opts.text || '').trim() || 'Tap Speak and start dictating into your own handwriting sheet...';
  const paragraphs = bodyText.replace(/\r\n/g, '\n').split('\n');

  const charLimit =
    typeof opts.maxVisibleChars === 'number' ? Math.max(0, opts.maxVisibleChars) : Number.MAX_SAFE_INTEGER;
  let visibleDrawn = 0;

  let cursorY = contentTop + dims.lineHeight;
  let globalCharIdx = 0;
  let renderedGlyphCount = 0;
  let fallbackCharCount = 0;

  const drawChar = (ch: string, drawX: number, baselineY: number): number => {
    const adv = measureCharAdvance(ch);
    if (ch === ' ') return adv;
    if (visibleDrawn >= charLimit) return adv;
    visibleDrawn++;

    const jitter = deterministicCharJitter(globalCharIdx++, opts.profile.slantDeg);
    const glyph = resolveGlyph(ch);

    if (glyph) {
      const isUpper = ch === ch.toUpperCase() && ch !== ch.toLowerCase();
      const targetH = fontSize * (isUpper ? 0.96 : 0.78) * jitter.scale;
      const targetW = Math.max(8, targetH * glyph.aspect);

      ctx.save();
      ctx.translate(drawX + targetW * 0.5, baselineY - targetH * 0.38 + jitter.dy);
      ctx.rotate((jitter.rotDeg * Math.PI) / 180);
      if (palette.isDark) {
        ctx.filter = 'brightness(1.85) saturate(0.65)';
      }
      ctx.drawImage(glyph.img, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
      ctx.restore();
      renderedGlyphCount++;
    } else {
      ctx.save();
      ctx.font = fontForCluster(ch);
      ctx.fillStyle = fallbackInkColor;
      ctx.translate(drawX, baselineY + jitter.dy);
      ctx.rotate(((jitter.rotDeg * 0.45) * Math.PI) / 180);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      fallbackCharCount++;
    }

    return adv;
  };

  for (const para of paragraphs) {
    if (cursorY > contentBottom - 8 || visibleDrawn >= charLimit) break;
    const trimmed = para.trim();
    if (!trimmed) {
      cursorY += dims.lineHeight * 0.8;
      continue;
    }

    const words = trimmed.split(/\s+/);
    let cursorX = dims.marginX;

    for (const word of words) {
      if (visibleDrawn >= charLimit) break;
      const wordW = measureWordAdvance(word);
      if (cursorX > dims.marginX && cursorX + wordW > dims.marginX + maxLineWidth) {
        cursorY += dims.lineHeight;
        cursorX = dims.marginX;
        if (cursorY > contentBottom - 8) break;
      }

      for (const ch of segmentGraphemes(word)) {
        if (visibleDrawn >= charLimit) break;
        if (cursorX > dims.marginX + maxLineWidth) {
          cursorY += dims.lineHeight;
          cursorX = dims.marginX;
          if (cursorY > contentBottom - 8) break;
        }
        cursorX += drawChar(ch, cursorX, cursorY - 10);
      }
      cursorX += measureCharAdvance(' ');
    }

    cursorY += dims.lineHeight;
  }

  // Personal Signature Stamp & Decorative Ink Seal at bottom right
  // Security rule: when Document Authenticity blankPhysicalSignature is active, never auto-stamp a signature image
  const footerCenterY = dims.height - Math.round(dims.footerHeight * 0.55);
  const sigImg = loadedGlyphs.get(SIGNATURE_GLYPH_KEY);
  const sigRec = opts.glyphMap[SIGNATURE_GLYPH_KEY];
  const suppressAutoSig = Boolean(opts.authenticity?.enabled && opts.authenticity?.blankPhysicalSignature !== false);
  if (!suppressAutoSig && sigImg && sigRec && visibleDrawn >= Math.min(bodyText.length, charLimit)) {
    const sigH = 44;
    const sigW = Math.min(200, sigH * (sigRec.aspect || 2.4));
    ctx.save();
    if (palette.isDark) ctx.filter = 'brightness(1.85) saturate(0.65)';
    ctx.drawImage(
      sigImg,
      dims.width - dims.marginX * 0.7 - sigW,
      footerCenterY - sigH * 0.65,
      sigW,
      sigH
    );
    ctx.restore();
  }

  const seal = opts.sealStyle || 'crest';
  if (seal !== 'none') {
    const sealX = dims.width - dims.marginX * 0.7 - (sigImg ? 235 : 26);
    const sealY = footerCenterY - 8;
    ctx.save();
    if (seal === 'wax') {
      ctx.fillStyle = palette.isDark ? 'rgba(244, 63, 94, 0.86)' : 'rgba(190, 18, 60, 0.88)';
      ctx.beginPath();
      ctx.arc(sealX, sealY, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sealX, sealY, 12.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RAA', sealX, sealY + 0.5);
    } else if (seal === 'nib') {
      ctx.fillStyle = fallbackInkColor;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(sealX, sealY - 14);
      ctx.lineTo(sealX + 10, sealY + 2);
      ctx.lineTo(sealX + 5, sealY + 14);
      ctx.lineTo(sealX - 5, sealY + 14);
      ctx.lineTo(sealX - 10, sealY + 2);
      ctx.closePath();
      ctx.fill();
    } else {
      // Minimal dual crescent seal
      ctx.strokeStyle = fallbackInkColor;
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(sealX - 3, sealY, 11, Math.PI * 0.35, Math.PI * 1.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sealX + 4, sealY, 11, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (opts.authenticity?.enabled) {
    const auth = opts.authenticity;
    const boxY = dims.height - dims.footerHeight + 8;
    const boxW = dims.width - dims.marginX * 2;
    const boxH = Math.max(66, dims.footerHeight - 16);
    ctx.save();
    ctx.strokeStyle = palette.isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(dims.marginX, boxY, boxW, boxH);

    ctx.fillStyle = palette.headerInk;
    ctx.globalAlpha = 0.88;
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `Prepared by: ${auth.preparedBy || 'Raa'}   |   Document ID: ${auth.documentId}   |   Date: ${auth.creationDate}`,
      dims.marginX + 14,
      boxY + 22
    );

    if (auth.showDisclosure !== false) {
      ctx.globalAlpha = 0.65;
      ctx.font = '500 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        auth.disclosureText || 'Digitally generated in my personal handwriting style — Sign physically below after printing',
        dims.marginX + 14,
        boxY + 40
      );
    }

    // Strictly blank physical signature area
    ctx.globalAlpha = 0.92;
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
    const sigLabelY = boxY + boxH - 12;
    ctx.fillText('Signature: _______________________________', dims.marginX + 14, sigLabelY);

    if (auth.verificationHashPrefix) {
      ctx.globalAlpha = 0.6;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      const hashTxt = `SHA256:${auth.verificationHashPrefix}`;
      const hashW = ctx.measureText(hashTxt).width;
      ctx.fillText(hashTxt, dims.marginX + boxW - hashW - 14, sigLabelY);
    }
    ctx.restore();
  } else {
    // Subtle Watermark Footer
    ctx.fillStyle = palette.headerInk;
    ctx.globalAlpha = 0.5;
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
    const letterCount = Object.keys(opts.glyphMap).filter((k) => k !== SIGNATURE_GLYPH_KEY).length;
    const calibratedLabel =
      renderedGlyphCount > 0
        ? `OWN HANDWRITING ENGINE (${letterCount} GLYPHS)`
        : 'VOICE TO INK STUDIO';
    ctx.fillText(
      `${calibratedLabel} • RAA'S DIARY`,
      dims.marginX,
      dims.height - Math.round(dims.footerHeight * 0.42)
    );
    ctx.globalAlpha = 1;
  }

  return { renderedGlyphCount, fallbackCharCount };
}
