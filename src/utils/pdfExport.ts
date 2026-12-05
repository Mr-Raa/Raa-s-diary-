import { jsPDF } from 'jspdf';
import type { GlyphRecord, SealStampStyle } from './handwritingEngine';
import {
  renderHandwrittenPagesToCanvases,
  type RenderHandwrittenPagesParams,
} from './handwritingPageRenderer';
import {
  PAGE_DIMENSIONS_MM,
  type PageOrientation,
  type PageSizeKey,
  sanitizePdfFilename,
} from './handwritingPagination';

export interface ExportSinglePdfOptions extends Omit<RenderHandwrittenPagesParams, 'pageNumberStart' | 'pageNumberTotalOverride'> {
  filename?: string;
}

export async function exportHandwrittenPdf(
  opts: ExportSinglePdfOptions
): Promise<{ filename: string; pageCount: number }> {
  const canvases = await renderHandwrittenPagesToCanvases(opts);
  const format = opts.pageSize === 'letter' ? 'letter' : 'a4';
  const [wMm, hMm] = PAGE_DIMENSIONS_MM[opts.pageSize][opts.orientation];
  const doc = new jsPDF({
    orientation: opts.orientation,
    unit: 'mm',
    format,
    compress: true,
  });

  canvases.forEach((canvas, idx) => {
    if (idx > 0) {
      doc.addPage(format, opts.orientation);
    }
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, wMm, hMm, undefined, 'FAST');
  });

  const filename = sanitizePdfFilename(opts.filename || opts.title || opts.dateLabel, 'mydayos-diary');
  doc.save(filename);
  return { filename, pageCount: canvases.length };
}

export interface BookEntryItem {
  dateLabel: string;
  title: string;
  moodLabel?: string;
  text: string;
  gratitude?: string;
  achievements?: string;
}

export interface ExportBookPdfOptions {
  entries: BookEntryItem[];
  paperStyle: string;
  pageSize: PageSizeKey;
  orientation: PageOrientation;
  marginMm: number;
  fontSize: number;
  lineScale: number;
  inkColor: string;
  slantDeg: number;
  letterSpacing: number;
  showDateHeader: boolean;
  showPageNumbers: boolean;
  glyphMap: Record<string, GlyphRecord>;
  sealStyle?: SealStampStyle;
  authorLabel?: string;
  filename?: string;
  onProgress?: (current: number, total: number) => void;
}

export async function exportJournalBookPdf(
  opts: ExportBookPdfOptions
): Promise<{ filename: string; pageCount: number; entryCount: number }> {
  const entries = opts.entries.length
    ? opts.entries
    : [{ dateLabel: 'Journal', title: 'Empty Journal', text: 'No entries selected.' }];

  const allCanvases: HTMLCanvasElement[] = [];

  for (let i = 0; i < entries.length; i++) {
    opts.onProgress?.(i + 1, entries.length);
    const entry = entries[i];
    const canvases = await renderHandwrittenPagesToCanvases({
      title: entry.title,
      dateLabel: entry.dateLabel,
      moodLabel: entry.moodLabel,
      text: entry.text,
      gratitude: entry.gratitude,
      achievements: entry.achievements,
      paperStyle: opts.paperStyle,
      pageSize: opts.pageSize,
      orientation: opts.orientation,
      marginMm: opts.marginMm,
      fontSize: opts.fontSize,
      lineScale: opts.lineScale,
      inkColor: opts.inkColor,
      slantDeg: opts.slantDeg,
      letterSpacing: opts.letterSpacing,
      showDateHeader: opts.showDateHeader,
      showPageNumbers: false, // We stamp unified book page numbers cleanly below!
      glyphMap: opts.glyphMap,
      sealStyle: opts.sealStyle,
      authorLabel: opts.authorLabel,
    });
    allCanvases.push(...canvases);
  }

  const format: 'a4' | 'letter' = opts.pageSize === 'letter' ? 'letter' : 'a4';
  const [wMm, hMm] = PAGE_DIMENSIONS_MM[opts.pageSize][opts.orientation];
  const doc = new jsPDF({
    orientation: opts.orientation,
    unit: 'mm',
    format,
    compress: true,
  });

  allCanvases.forEach((canvas, idx) => {
    if (idx > 0) doc.addPage(format, opts.orientation);

    if (opts.showPageNumbers) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.fillStyle = opts.paperStyle === 'paper-obsidian' ? '#94a3b8' : '#64748b';
        ctx.font = '500 16px "JetBrains Mono", "Inter", monospace';
        const label = `Page ${idx + 1} of ${allCanvases.length}`;
        const tw = ctx.measureText(label).width;
        ctx.fillText(label, (canvas.width - tw) / 2, canvas.height - Math.max(18, opts.marginMm * 2.5));
        ctx.restore();
      }
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, wMm, hMm, undefined, 'FAST');
  });

  const filename = sanitizePdfFilename(opts.filename || 'mydayos-journal-book', 'mydayos-journal-book');
  doc.save(filename);
  return { filename, pageCount: allCanvases.length, entryCount: entries.length };
}
