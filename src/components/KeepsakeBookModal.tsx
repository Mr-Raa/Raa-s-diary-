import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, FileText, Loader2, Printer } from 'lucide-react';
import type { BootstrapData } from '../api/client';
import { api } from '../api/client';
import { formatDateReadable } from '../utils/dateLogic';
import { type GlyphRecord, loadHandwritingGlyphMap } from '../utils/handwritingEngine';
import type { PageOrientation, PageSizeKey } from '../utils/handwritingPagination';
import { exportJournalBookPdf } from '../utils/pdfExport';
import { GlassModal } from './GlassModal';
import { GlassSelect } from './GlassSelect';

interface KeepsakeBookModalProps {
  open: boolean;
  onClose: () => void;
  data: BootstrapData;
  onRefresh?: () => Promise<void>;
}

const PAPER_LABELS = [
  { value: 'paper-cream', label: 'Warm Cream Ruled' },
  { value: 'paper-white-ruled', label: 'Classic White Ruled' },
  { value: 'paper-muji', label: 'Minimal Dotted' },
  { value: 'paper-vintage', label: 'Vintage Kraft' },
  { value: 'paper-obsidian', label: 'Night Obsidian' },
  { value: 'paper-plain', label: 'Plain Clean Sheet' },
];

export const KeepsakeBookModal: React.FC<KeepsakeBookModalProps> = ({ open, onClose, data, onRefresh }) => {
  const [copied, setCopied] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [paperStyle, setPaperStyle] = useState<string>(data.settings.defaultPaperStyle || 'paper-cream');
  const [pageSize, setPageSize] = useState<PageSizeKey>(
    data.settings.defaultPageSize === 'Letter' ? 'letter' : 'a4'
  );
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const [showDateHeader, setShowDateHeader] = useState(true);
  const [filename, setFilename] = useState(`mydayos-journal-book-${data.today.slice(0, 7)}`);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [exportNotice, setExportNotice] = useState('');
  const [glyphMap, setGlyphMap] = useState<Record<string, GlyphRecord>>({});

  const defaultProfile = useMemo(
    () => data.handwritingProfiles.find((p) => p.isDefault) || data.handwritingProfiles[0] || null,
    [data.handwritingProfiles]
  );

  useEffect(() => {
    if (!open) return;
    loadHandwritingGlyphMap()
      .then((localMap) => {
        const merged = { ...localMap };
        const profileGlyphs = defaultProfile
          ? data.handwritingGlyphs.filter((g) => g.profileId === defaultProfile.id)
          : data.handwritingGlyphs;
        for (const g of profileGlyphs) {
          if (!merged[g.char]) {
            merged[g.char] = {
              char: g.char,
              dataUrl: g.dataUrl,
              aspect: g.aspect,
              updatedAt: g.updatedAt,
              source: g.source,
            };
          }
        }
        setGlyphMap(merged);
      })
      .catch(() => {});
  }, [open, defaultProfile, data.handwritingGlyphs]);

  const journals = useMemo(() => {
    const list = [...(data.journals || [])].filter((j) => !j.archived);
    list.sort((a, b) => (b.date > a.date ? 1 : -1));
    if (selectedMonth === 'all') return list;
    return list.filter((j) => j.date.startsWith(selectedMonth));
  }, [data.journals, selectedMonth]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    (data.journals || []).forEach((j) => {
      if (j.date && j.date.length >= 7) {
        set.add(j.date.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => (b > a ? 1 : -1));
  }, [data.journals]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdfBook = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    setExportNotice('');
    setExportProgress('Preparing handwritten pages...');
    try {
      const result = await exportJournalBookPdf({
        entries: journals.map((j) => ({
          dateLabel: formatDateReadable(j.date, data.settings.dateFormat),
          title: j.title || `Journal Entry · ${j.date}`,
          moodLabel: j.mood,
          text: j.editedText || j.reflection || j.originalTranscript || '(No written content)',
          gratitude: j.gratitude,
          achievements: j.achievements,
        })),
        paperStyle,
        pageSize,
        orientation,
        marginMm: defaultProfile?.marginMm ?? 18,
        fontSize: defaultProfile?.fontSize ?? 24,
        lineScale: defaultProfile?.lineScale ?? 1.0,
        inkColor: defaultProfile?.inkColor || data.settings.defaultInkColor || '#1b3b72',
        slantDeg: defaultProfile?.slantDeg ?? -1.5,
        letterSpacing: defaultProfile?.letterSpacing ?? 0.3,
        showDateHeader,
        showPageNumbers,
        glyphMap,
        sealStyle: 'crest',
        authorLabel: data.user.name,
        filename,
        onProgress: (cur, total) => setExportProgress(`Rendering entry ${cur} of ${total}...`),
      });

      await api.post('/api/exports', {
        exportType: selectedMonth === 'all' ? 'full_journal_book' : `journal_${selectedMonth}`,
        filename: result.filename,
        format: 'pdf',
        entryCount: result.entryCount,
      });
      if (onRefresh) await onRefresh();
      setExportNotice(`Downloaded ${result.filename} (${result.pageCount} pages, ${result.entryCount} entries).`);
    } catch (err) {
      setExportNotice(`Export failed: ${(err as Error).message}`);
    } finally {
      setExportingPdf(false);
      setExportProgress('');
    }
  };

  const handleCopyMarkdown = async () => {
    let md = `# Raa's Diary — Personal Keepsake Journal\nGenerated on: ${data.today}\n\n---\n\n`;
    journals.forEach((j) => {
      md += `## ${formatDateReadable(j.date, data.settings.dateFormat)}${j.title ? ` — ${j.title}` : ''}\n`;
      md += `**Mood:** ${j.mood}\n\n`;
      if (j.reflection) md += `${j.reflection}\n\n`;
      if (j.achievements) md += `### Wins & Milestones\n${j.achievements}\n\n`;
      if (j.gratitude) md += `### Gratitude & Appreciation\n${j.gratitude}\n\n`;
      md += `---\n\n`;
    });
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      maxWidth="max-w-4xl"
      title="Printable Keepsake Diary Book & Multi-Page PDF Studio"
      subtitle="Export multi-page handwritten PDF books (Gujarati, Hindi, English + your ink glyphs) or print cleanly"
    >
      <div className="space-y-4">
        {/* PDF Studio Controls */}
        <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-3 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Month Scope</label>
              <GlassSelect
                value={selectedMonth}
                onChange={setSelectedMonth}
                ariaLabel="Filter journal month"
                className="w-full px-3 py-1.5 text-xs"
                options={[
                  { value: 'all', label: `All Entries (${(data.journals || []).length})` },
                  ...availableMonths.map((m) => ({ value: m, label: m })),
                ]}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Paper Style</label>
              <GlassSelect
                value={paperStyle}
                onChange={setPaperStyle}
                ariaLabel="PDF paper style"
                className="w-full px-3 py-1.5 text-xs"
                options={PAPER_LABELS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Page Size</label>
              <GlassSelect
                value={pageSize}
                onChange={(v) => setPageSize(v as PageSizeKey)}
                ariaLabel="PDF page size"
                className="w-full px-3 py-1.5 text-xs"
                options={[
                  { value: 'a4', label: 'A4 (210 × 297 mm)' },
                  { value: 'letter', label: 'US Letter' },
                ]}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Orientation</label>
              <GlassSelect
                value={orientation}
                onChange={(v) => setOrientation(v as PageOrientation)}
                ariaLabel="PDF orientation"
                className="w-full px-3 py-1.5 text-xs"
                options={[
                  { value: 'portrait', label: 'Portrait' },
                  { value: 'landscape', label: 'Landscape' },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showDateHeader}
                  onChange={(e) => setShowDateHeader(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span>Date &amp; Mood Headers</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPageNumbers}
                  onChange={(e) => setShowPageNumbers(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span>Page Numbers</span>
              </label>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-none justify-end">
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                aria-label="PDF file name"
                placeholder="PDF filename"
                className="glass-input px-3 py-1.5 text-xs font-mono-num w-44 sm:w-56"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11px] text-[var(--text-secondary)]">
              Profile: <strong>{defaultProfile?.name || "Raa's Natural Hand"}</strong> · {Object.keys(glyphMap).length} captured glyphs + calibrated script fallback
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="glass-button px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied MD!' : 'Copy Markdown'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="glass-button px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print View</span>
              </button>
              <button
                type="button"
                disabled={exportingPdf || journals.length === 0}
                onClick={handleDownloadPdfBook}
                className="glass-button-primary px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>{exportingPdf ? exportProgress || 'Building PDF...' : 'Download Multi-Page PDF'}</span>
              </button>
            </div>
          </div>

          {exportNotice && (
            <div className="text-xs font-medium text-[var(--success)]">{exportNotice}</div>
          )}
        </div>

        {/* Printable Keepsake Book Preview Container */}
        <div className="max-h-[42vh] overflow-y-auto no-scrollbar rounded-2xl border border-[var(--glass-border)] bg-[var(--surface)] p-4 sm:p-6 space-y-6 text-[var(--text-primary)] print:max-h-none print:p-0 print:border-none print:bg-white print:text-black">
          <div className="text-center py-4 border-b border-[var(--glass-border-subtle)] space-y-1.5">
            <div className="inline-block p-2.5 rounded-2xl bg-[var(--accent)]/15 border border-[var(--accent)]/30 text-[var(--accent)] mb-1">
              <BookOpen className="w-6 h-6 mx-auto" />
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight">
              Raa&apos;s Diary — Personal Keepsake
            </h1>
            <p className="text-xs text-[var(--text-muted)] print:text-gray-600">
              {journals.length} Recorded Entries · Prepared for {data.user.name}
            </p>
          </div>

          {journals.length === 0 ? (
            <p className="text-xs text-center text-[var(--text-muted)] py-6">
              No journal entries recorded for this filter yet.
            </p>
          ) : (
            journals.map((j) => (
              <div
                key={j.id}
                className="p-4 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2 print:bg-transparent print:border-b print:border-gray-300 print:p-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold font-mono-num text-sm">
                    {formatDateReadable(j.date, data.settings.dateFormat)}
                    {j.title ? ` — ${j.title}` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] font-semibold">
                    {j.mood}
                  </span>
                </div>
                {(j.editedText || j.reflection) && (
                  <p className="font-diary text-base leading-relaxed whitespace-pre-line">
                    {j.editedText || j.reflection}
                  </p>
                )}
                {j.achievements && (
                  <div className="text-xs text-[var(--success)]">Wins: {j.achievements}</div>
                )}
                {j.gratitude && (
                  <div className="text-xs text-amber-500">Gratitude: {j.gratitude}</div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Export History */}
        {data.exportHistory.length > 0 && (
          <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2 print:hidden">
            <div className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Recent PDF &amp; File Exports</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.exportHistory.slice(0, 6).map((ex) => (
                <div
                  key={ex.id}
                  className="px-2.5 py-1 rounded-xl bg-[var(--surface-card)] border border-[var(--glass-border-subtle)] text-[11px] flex items-center gap-2"
                >
                  <span className="font-mono-num font-semibold">{ex.filename}</span>
                  <span className="text-[var(--text-muted)]">({ex.entryCount} entries)</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </GlassModal>
  );
};
