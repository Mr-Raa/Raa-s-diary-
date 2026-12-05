import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Download,
  Eraser,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Sparkles,
  Stamp,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import type { HandwritingProfileRecord } from '../types';
import { computeHandwritingCoverage, EXTENDED_SHEET_BANKS } from '../utils/handwritingPagination';
import { transformSampleImageDataUrl } from '../utils/handwritingPageRenderer';
import { GlassModal } from './GlassModal';
import { LiquidGlassSegmented } from './LiquidGlass';
import {
  clearAllHandwritingGlyphs,
  computeRevealStep,
  deleteHandwritingGlyph,
  DIGIT_PUNCT_CHARS,
  type DocumentAuthenticityOptions,
  type ExportPreset,
  extractGlyphsFromDetectedBoxes,
  extractInkGlyphFromCanvas,
  extractProfileFromCasualPhoto,
  generatePrintableGuideSheetPng,
  type GlyphRecord,
  GUJARATI_CORE_CHARS,
  HINDI_CORE_CHARS,
  HANDWRITING_GUIDE_CHARS,
  type HandwritingCalibrationProfile,
  LATIN_LOWER_CHARS,
  LATIN_UPPER_CHARS,
  renderHandwrittenSheetToCanvas,
  saveHandwritingGlyph,
  saveHandwritingGlyphBatch,
  type SealStampStyle,
  segmentOfflinePhotoCutouts,
  SIGNATURE_GLYPH_KEY,
  sliceGuidedSheetPhoto,
} from '../utils/handwritingEngine';

export interface HandwrittenLiveCanvasProps {
  text: string;
  dateLabel: string;
  moodLabel?: string;
  titleLabel?: string;
  paperStyle: string;
  preset: ExportPreset;
  profile: HandwritingCalibrationProfile;
  glyphMap: Record<string, GlyphRecord>;
  sealStyle?: SealStampStyle;
  authenticity?: DocumentAuthenticityOptions;
}

const PAPER_CSS_TO_ENGINE: Record<string, string> = {
  'paper-white-ruled': 'white',
  'paper-cream': 'cream',
  'paper-muji': 'grid',
  'paper-obsidian': 'obsidian',
  'paper-vintage': 'vintage',
  'paper-plain': 'blossom',
};

export function mapPaperClassToStyle(paperStyle: string): string {
  return PAPER_CSS_TO_ENGINE[paperStyle] || 'white';
}

/**
 * Live hardware-accelerated hybrid Canvas renderer: renders captured
 * user glyph PNGs alongside calibrated cursive ink on ruled/grid paper.
 */
export const HandwrittenLiveCanvas: React.FC<HandwrittenLiveCanvasProps> = ({
  text,
  dateLabel,
  moodLabel,
  titleLabel,
  paperStyle,
  preset,
  profile,
  glyphMap,
  sealStyle = 'crest',
  authenticity,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderMeta, setRenderMeta] = useState({ renderedGlyphCount: 0, fallbackCharCount: 0 });
  const [rendering, setRendering] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [revealLimit, setRevealLimit] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!replaying) return;
    const total = Math.max(1, (text || '').replace(/\s+/g, '').length);
    let current = 2;
    setRevealLimit(current);
    const id = window.setInterval(() => {
      current = computeRevealStep(current, total, Math.max(2, Math.ceil(total / 26)));
      setRevealLimit(current);
      if (current >= total) {
        window.clearInterval(id);
        setReplaying(false);
        setRevealLimit(undefined);
      }
    }, 45);
    return () => window.clearInterval(id);
  }, [replaying, text]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      setRendering(true);
      try {
        const meta = await renderHandwrittenSheetToCanvas(canvas, {
          text,
          dateLabel,
          moodLabel,
          titleLabel,
          paperStyle: mapPaperClassToStyle(paperStyle),
          preset,
          profile,
          glyphMap,
          maxVisibleChars: revealLimit,
          sealStyle,
          authenticity,
        });
        if (active) setRenderMeta(meta);
      } finally {
        if (active) setRendering(false);
      }
    }, replaying ? 8 : 55);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [text, dateLabel, moodLabel, titleLabel, paperStyle, preset, profile, glyphMap, revealLimit, replaying, sealStyle, authenticity]);

  const capturedTotal = Object.keys(glyphMap).filter((k) => k !== SIGNATURE_GLYPH_KEY).length;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
          <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
          {capturedTotal > 0
            ? `${capturedTotal} real glyphs saved • ${renderMeta.renderedGlyphCount} stamped on this page`
            : 'Calibrated fountain-ink renderer active (draw or scan letters for exact match)'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReplaying(true)}
            disabled={replaying || !text.trim()}
            className="glass-button px-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 text-[var(--accent)] cursor-pointer disabled:opacity-45"
          >
            <Play className="w-3 h-3" />
            <span>{replaying ? 'Writing...' : 'Replay Writing'}</span>
          </button>
          <span className="text-[var(--text-muted)] font-mono-num">
            {rendering ? 'Inking...' : `${preset.toUpperCase()} Sheet`}
          </span>
        </div>
      </div>

      <div className="rounded-2xl overflow-hidden border border-[var(--glass-border)] bg-black/5 dark:bg-black/25 shadow-lg flex justify-center p-2 sm:p-4">
        <canvas
          ref={canvasRef}
          className="max-w-full h-auto rounded-xl shadow-md"
          style={{
            maxHeight: preset === 'story' ? '560px' : '500px',
            width: 'auto',
          }}
        />
      </div>
    </div>
  );
};

export interface OwnHandwritingStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: StudioTab;
  profile: HandwritingCalibrationProfile & { profileName?: string };
  onUpdateProfile: (patch: Partial<HandwritingCalibrationProfile & { profileName?: string }>) => void;
  glyphMap: Record<string, GlyphRecord>;
  onGlyphMapChanged: (nextMap: Record<string, GlyphRecord>) => void;
  onNotify?: (msg: string) => void;
  profiles?: HandwritingProfileRecord[];
  activeProfileId?: string;
  onSelectProfile?: (profile: HandwritingProfileRecord) => void;
  onProfilesRefresh?: () => Promise<void>;
}

export type StudioTab = 'photo' | 'sheet' | 'draw' | 'sign';
type CharBankKey = 'upper' | 'lower' | 'digits' | 'gujarati' | 'hindi';

const CHAR_BANKS: Record<CharBankKey, { label: string; chars: string[] }> = {
  upper: { label: 'A-Z', chars: LATIN_UPPER_CHARS },
  lower: { label: 'a-z', chars: LATIN_LOWER_CHARS },
  digits: { label: '0-9 & Symbols', chars: DIGIT_PUNCT_CHARS },
  gujarati: { label: 'ગુજરાતી અક્ષર', chars: GUJARATI_CORE_CHARS },
  hindi: { label: 'हिन्दी अक्षर', chars: HINDI_CORE_CHARS },
};

export const OwnHandwritingStudioModal: React.FC<OwnHandwritingStudioModalProps> = ({
  open,
  onClose,
  initialTab = 'photo',
  profile,
  onUpdateProfile,
  glyphMap,
  onGlyphMapChanged,
  onNotify,
  profiles = [],
  activeProfileId,
  onSelectProfile,
  onProfilesRefresh,
}) => {
  const [tab, setTab] = useState<StudioTab>(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);
  const [bankKey, setBankKey] = useState<CharBankKey>('upper');
  const [activeChar, setActiveChar] = useState<string>('A');
  const [hasStroke, setHasStroke] = useState(false);
  const [busy, setBusy] = useState(false);

  // SQLite Multi-Profile & Cleanup Studio state
  const [newProfileOpen, setNewProfileOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [selectedSheetBankKey, setSelectedSheetBankKey] = useState<string>('upper-1');

  // Pre-slicing Photo Crop/Rotate/Cleanup Adjuster
  const [rawPhotoUrl, setRawPhotoUrl] = useState<string>('');
  const [cleanPreviewUrl, setCleanPreviewUrl] = useState<string>('');
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [brightness, setBrightness] = useState(8);
  const [contrast, setContrast] = useState(24);
  const [cleanPaper, setCleanPaper] = useState(true);
  const [cropInset, setCropInset] = useState({ top: 0, right: 0, bottom: 0, left: 0 });

  // AI Photo Handwriting Recognition + Offline Cutouts State
  const [aiRecognition, setAiRecognition] = useState<{
    mode: 'ai' | 'offline-fallback';
    detectedLanguage: string;
    styleSummary: string;
    transcribedText: string;
    extractedCount: number;
  } | null>(null);
  const [offlineCutouts, setOfflineCutouts] = useState<
    Array<{ id: string; dataUrl: string; aspect: number; label: string }>
  >([]);

  const padCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sheetUploadRef = useRef<HTMLInputElement | null>(null);
  const casualPhotoRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const selectedSheetBank = useMemo(
    () => EXTENDED_SHEET_BANKS.find((b) => b.key === selectedSheetBankKey) || EXTENDED_SHEET_BANKS[0],
    [selectedSheetBankKey]
  );

  const coverage = useMemo(
    () => computeHandwritingCoverage(Object.keys(glyphMap), SIGNATURE_GLYPH_KEY),
    [glyphMap]
  );

  const activeSqlProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0],
    [profiles, activeProfileId]
  );

  useEffect(() => {
    if (!rawPhotoUrl) {
      setCleanPreviewUrl('');
      return;
    }
    let cancelled = false;
    transformSampleImageDataUrl(rawPhotoUrl, {
      rotateDeg,
      brightness,
      contrast,
      cleanPaper,
      cropTopPct: cropInset.top,
      cropRightPct: cropInset.right,
      cropBottomPct: cropInset.bottom,
      cropLeftPct: cropInset.left,
    })
      .then((res) => {
        if (!cancelled) setCleanPreviewUrl(res.dataUrl);
      })
      .catch(() => {
        if (!cancelled) setCleanPreviewUrl(rawPhotoUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [rawPhotoUrl, rotateDeg, brightness, contrast, cleanPaper, cropInset]);

  const syncRecordsToProfile = async (records: GlyphRecord[]) => {
    if (!activeProfileId || records.length === 0) return;
    try {
      await api.post('/api/handwriting/glyphs', {
        profileId: activeProfileId,
        glyphs: records.map((r) => ({
          char: r.char,
          dataUrl: r.dataUrl,
          aspect: r.aspect,
          source: r.source,
        })),
      });
      await onProfilesRefresh?.();
    } catch {
      // keep local IndexedDB copy safely
    }
  };

  const clearPad = () => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  useEffect(() => {
    if (open) {
      clearPad();
    }
  }, [open, activeChar, tab]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getPointerPos(e);
    isDrawingRef.current = true;
    lastPtRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = profile.inkColor || '#1e3a8a';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current) return;
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getPointerPos(e);
    const prev = lastPtRef.current;
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const width = Math.max(5.5, Math.min(10.5, 9.2 - dist * 0.08));

    ctx.strokeStyle = profile.inkColor || '#1e3a8a';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleSaveDrawnLetter = async () => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const extracted = extractInkGlyphFromCanvas(canvas, {
      isPhotoPaper: false,
      tintColor: profile.inkColor,
    });
    if (!extracted) {
      onNotify?.('Please draw the letter inside the ink box first');
      return;
    }

    const record: GlyphRecord = {
      char: activeChar,
      dataUrl: extracted.dataUrl,
      aspect: extracted.aspect,
      updatedAt: new Date().toISOString(),
      source: 'draw',
    };

    await saveHandwritingGlyph(record);
    await syncRecordsToProfile([record]);
    const nextMap = { ...glyphMap, [activeChar]: record };
    onGlyphMapChanged(nextMap);

    // Advance cleanly to next uncaptured char in current bank
    const bankChars = CHAR_BANKS[bankKey].chars;
    const curIdx = bankChars.indexOf(activeChar);
    const nextUncaptured =
      bankChars.slice(curIdx + 1).find((c) => !nextMap[c]) ||
      bankChars[curIdx + 1] ||
      bankChars[0];
    setActiveChar(nextUncaptured);
    clearPad();
    onNotify?.(`Saved handwritten glyph "${activeChar}"`);
  };

  const handleSaveSignature = async () => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const extracted = extractInkGlyphFromCanvas(canvas, {
      isPhotoPaper: false,
      tintColor: profile.inkColor,
    });
    if (!extracted) {
      onNotify?.('Please sign inside the signature box first');
      return;
    }
    const record: GlyphRecord = {
      char: SIGNATURE_GLYPH_KEY,
      dataUrl: extracted.dataUrl,
      aspect: extracted.aspect,
      updatedAt: new Date().toISOString(),
      source: 'draw',
    };
    await saveHandwritingGlyph(record);
    await syncRecordsToProfile([record]);
    onGlyphMapChanged({ ...glyphMap, [SIGNATURE_GLYPH_KEY]: record });
    clearPad();
    onNotify?.('Saved your personal pen signature for diary exports');
  };

  const handleRemoveGlyph = async (char: string) => {
    await deleteHandwritingGlyph(char);
    const nextMap = { ...glyphMap };
    delete nextMap[char];
    onGlyphMapChanged(nextMap);
    onNotify?.(`Removed glyph "${char}"`);
  };

  const handleClearBank = async () => {
    await clearAllHandwritingGlyphs();
    if (activeProfileId) {
      try {
        await api.del(`/api/handwriting/profiles/${activeProfileId}/glyphs`);
        await onProfilesRefresh?.();
      } catch {}
    }
    onGlyphMapChanged({});
    onNotify?.('Cleared all saved handwriting glyphs');
  };

  const handleDownloadPrintableSheet = () => {
    const url = generatePrintableGuideSheetPng(selectedSheetBank.chars);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `mydayos-sheet-${selectedSheetBank.key}.png`;
    a.click();
    onNotify?.(`Downloaded 4x4 calibration sheet (${selectedSheetBank.label})`);
  };

  const handleSelectRawSheetFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawPhotoUrl(reader.result);
        setRotateDeg(0);
        setCropInset({ top: 0, right: 0, bottom: 0, left: 0 });
        setBrightness(8);
        setContrast(24);
        setCleanPaper(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExtractPreparedSheet = async () => {
    const srcUrl = cleanPreviewUrl || rawPhotoUrl;
    if (!srcUrl) return;
    setBusy(true);
    try {
      const resp = await fetch(srcUrl);
      const blob = await resp.blob();
      const file = new File([blob], 'cleaned-sheet.png', { type: 'image/png' });
      const records = await sliceGuidedSheetPhoto(file, selectedSheetBank.chars, profile.inkColor);
      if (records.length === 0) {
        onNotify?.('Could not detect dark ink strokes cleanly — adjust contrast or crop borders');
        return;
      }
      await saveHandwritingGlyphBatch(records);
      await syncRecordsToProfile(records);
      const nextMap = { ...glyphMap };
      for (const r of records) nextMap[r.char] = r;
      onGlyphMapChanged(nextMap);
      setRawPhotoUrl('');
      setCleanPreviewUrl('');
      onNotify?.(`Extracted ${records.length} real glyphs from ${selectedSheetBank.label}`);
    } catch {
      onNotify?.('Unable to slice calibration sheet photo');
    } finally {
      setBusy(false);
    }
  };

  const handleCasualPhoto = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setAiRecognition(null);
    setOfflineCutouts([]);
    try {
      const res = await extractProfileFromCasualPhoto(file);
      let nextSlant = res.slantDeg;
      let nextSpacing = profile.letterSpacing;
      let extractedRecords: GlyphRecord[] = [];
      let recognitionInfo: {
        mode: 'ai' | 'offline-fallback';
        detectedLanguage: string;
        styleSummary: string;
        transcribedText: string;
      } | null = null;

      // Run AI Multimodal Handwriting Recognition (Gemini Vision when connected; graceful offline cutouts otherwise)
      try {
        const mimeMatch = res.thumbUrl.match(/^data:([^;]+);base64,/);
        const aiRes = await api.post<{
          mode: 'ai' | 'offline-fallback';
          detectedLanguage: string;
          styleSummary: string;
          suggestedSlantDeg: number;
          suggestedLetterSpacing: number;
          transcribedText: string;
          glyphDetections: Array<{ char: string; box2d: [number, number, number, number] }>;
        }>('/api/handwriting/recognize-photo', {
          imageBase64: res.thumbUrl,
          imageMimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
        });

        recognitionInfo = {
          mode: aiRes.mode,
          detectedLanguage: aiRes.detectedLanguage,
          styleSummary: aiRes.styleSummary,
          transcribedText: aiRes.transcribedText,
        };

        if (aiRes.mode === 'ai') {
          nextSlant = aiRes.suggestedSlantDeg ?? res.slantDeg;
          nextSpacing = aiRes.suggestedLetterSpacing ?? profile.letterSpacing;
          if (aiRes.glyphDetections?.length > 0) {
            extractedRecords = await extractGlyphsFromDetectedBoxes(
              file,
              aiRes.glyphDetections,
              res.inkColor
            );
          }
        }
      } catch {
        // Offline local stroke segmentation still works seamlessly below
      }

      if (extractedRecords.length > 0) {
        await saveHandwritingGlyphBatch(extractedRecords);
        await syncRecordsToProfile(extractedRecords);
        const nextMap = { ...glyphMap };
        for (const r of extractedRecords) nextMap[r.char] = r;
        onGlyphMapChanged(nextMap);
      } else {
        const rawCutouts = await segmentOfflinePhotoCutouts(file, res.inkColor, 18);
        setOfflineCutouts(rawCutouts.map((c) => ({ ...c, label: '' })));
      }

      onUpdateProfile({
        inkColor: res.inkColor,
        slantDeg: nextSlant,
        letterSpacing: nextSpacing,
        thumbUrl: res.thumbUrl,
        profileName: file.name.replace(/\.[^/.]+$/, '').slice(0, 26) || 'My Handwriting',
      });

      if (activeProfileId) {
        const nextSamples = [
          {
            id: `smp_${Date.now()}`,
            name: file.name,
            dataUrl: res.thumbUrl,
            width: 240,
            height: 180,
            uploadedAt: new Date().toISOString(),
          },
          ...(activeSqlProfile?.sampleImages || []).slice(0, 3),
        ];
        await api.put(`/api/handwriting/profiles/${activeProfileId}`, {
          inkColor: res.inkColor,
          slantDeg: nextSlant,
          letterSpacing: nextSpacing,
          thumbUrl: res.thumbUrl,
          sampleImages: nextSamples,
        });
        await onProfilesRefresh?.();
      }

      setAiRecognition({
        mode: recognitionInfo?.mode || 'offline-fallback',
        detectedLanguage: recognitionInfo?.detectedLanguage || 'Detected Ink',
        styleSummary:
          recognitionInfo?.styleSummary ||
          'Ink color, slant angle, and isolated letter cutouts extracted locally.',
        transcribedText: recognitionInfo?.transcribedText || '',
        extractedCount: extractedRecords.length,
      });

      onNotify?.(
        extractedRecords.length > 0
          ? `AI learned ${extractedRecords.length} real letters from your handwriting photo!`
          : 'Ink, slant & letter cutouts extracted from your photo — assign letters below to train.'
      );
    } catch {
      onNotify?.('Could not read photo sample');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOfflineCutouts = async () => {
    const labeled = offlineCutouts.filter((c) => c.label.trim().length > 0);
    if (labeled.length === 0) {
      onNotify?.('Type the matching character under at least one ink cutout first');
      return;
    }
    const nowIso = new Date().toISOString();
    const newRecords: GlyphRecord[] = labeled.map((c) => ({
      char: Array.from(c.label.trim())[0],
      dataUrl: c.dataUrl,
      aspect: c.aspect,
      updatedAt: nowIso,
      source: 'photo',
    }));
    await saveHandwritingGlyphBatch(newRecords);
    await syncRecordsToProfile(newRecords);
    const nextMap = { ...glyphMap };
    for (const r of newRecords) nextMap[r.char] = r;
    onGlyphMapChanged(nextMap);
    setOfflineCutouts((prev) => prev.filter((c) => !c.label.trim()));
    onNotify?.(`Trained ${newRecords.length} real handwritten letter(s) into your profile!`);
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim() || creatingProfile) return;
    setCreatingProfile(true);
    try {
      const res = await api.post<{ profile: HandwritingProfileRecord }>('/api/handwriting/profiles', {
        name: newProfileName.trim(),
        inkColor: profile.inkColor,
        slantDeg: profile.slantDeg,
        letterSpacing: profile.letterSpacing,
        lineScale: profile.lineScale,
        isDefault: profiles.length === 0,
      });
      await onProfilesRefresh?.();
      onSelectProfile?.(res.profile);
      setNewProfileName('');
      setNewProfileOpen(false);
      onNotify?.(`Created handwriting profile "${res.profile.name}"`);
    } finally {
      setCreatingProfile(false);
    }
  };

  const capturedCount = Object.keys(glyphMap).length;
  const activeBankChars = CHAR_BANKS[bankKey].chars;

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="Personal Handwriting Studio"
      subtitle={`${coverage.totalCaptured} real pen glyphs synced · ${coverage.corePercent}% core script coverage`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* SQLite Multi-Profile Switcher & Manager */}
        {profiles.length > 0 && (
          <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {profiles.map((p) => {
                  const isActive = p.id === (activeProfileId || profiles[0]?.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectProfile?.(p)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        isActive ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-secondary)]'
                      }`}
                    >
                      {p.isDefault && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                      <span>{p.name}</span>
                      <span className="font-mono-num opacity-75">({p.glyphCount})</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setNewProfileOpen((v) => !v)}
                  className="glass-button px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> New Profile
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                {activeSqlProfile && !activeSqlProfile.isDefault && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.post(`/api/handwriting/profiles/${activeSqlProfile.id}/default`, {});
                      await onProfilesRefresh?.();
                      onNotify?.(`Set "${activeSqlProfile.name}" as default profile`);
                    }}
                    className="glass-button px-2.5 py-1 rounded-xl text-[11px]"
                  >
                    Set Default
                  </button>
                )}
                {activeProfileId && capturedCount > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await syncRecordsToProfile(Object.values(glyphMap));
                      onNotify?.('Synced local glyphs to SQLite profile');
                    }}
                    className="glass-button px-2.5 py-1 rounded-xl text-[11px] text-[var(--accent)]"
                  >
                    Sync to DB
                  </button>
                )}
                {profiles.length > 1 && activeSqlProfile && (
                  deleteConfirmId === activeSqlProfile.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.del(`/api/handwriting/profiles/${activeSqlProfile.id}`);
                          setDeleteConfirmId(null);
                          await onProfilesRefresh?.();
                        }}
                        className="px-2.5 py-1 rounded-xl bg-rose-500 text-white text-[11px] font-semibold"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(null)}
                        className="glass-button px-2 py-1 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(activeSqlProfile.id)}
                      aria-label={`Delete profile ${activeSqlProfile.name}`}
                      className="glass-button p-1.5 text-[var(--danger)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </div>

            {newProfileOpen && (
              <form onSubmit={handleCreateProfile} className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="Profile name (e.g. Fast Notes, Neat Journal)"
                  className="glass-input flex-1 min-w-[200px] px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={creatingProfile || !newProfileName.trim()}
                  className="glass-button-primary px-3.5 py-1.5 text-xs font-semibold"
                >
                  Create
                </button>
              </form>
            )}
          </div>
        )}

        {/* Honest Hybrid Engine Coverage Strip */}
        <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              Character Coverage · Core Latin {coverage.corePercent}%
            </span>
            <div className="flex flex-wrap gap-2 font-mono-num text-[11px] text-[var(--text-secondary)]">
              <span>A-Z {coverage.uppercaseDone}/{coverage.uppercaseTotal}</span>
              <span>a-z {coverage.lowercaseDone}/{coverage.lowercaseTotal}</span>
              <span>0-9 {coverage.digitsDone}/{coverage.digitsTotal}</span>
              <span>ગુજરાતી {coverage.gujaratiDone}/{coverage.gujaratiTotal}</span>
              <span>हिन्दी {coverage.hindiDone}/{coverage.hindiTotal}</span>
              <span className={coverage.hasSignature ? 'text-[var(--success)]' : ''}>
                Sign: {coverage.hasSignature ? 'Saved' : 'None'}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Hybrid Rendering: captured characters stamp directly from your real pen strokes; uncaptured letters &amp; multi-script ligatures render in calibrated script ink matching your slant &amp; pen color.
          </p>
        </div>

        {/* Native liquidglass.dev Optical Lens Studio Mode Tabs */}
        <div className="flex justify-center overflow-x-auto no-scrollbar">
          <LiquidGlassSegmented
            value={tab}
            onChange={(val) => setTab(val as StudioTab)}
            label="Handwriting Studio Mode"
            options={[
              { value: 'photo', label: '1. Upload Photo' },
              { value: 'sheet', label: '2. 4x4 Sheet' },
              { value: 'draw', label: '3. Letters' },
              { value: 'sign', label: '4. Signature' },
            ]}
          />
        </div>

        {/* TAB 1: Live Pen/Finger Drawing Studio */}
        {tab === 'draw' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(CHAR_BANKS) as CharBankKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setBankKey(key);
                      setActiveChar(CHAR_BANKS[key].chars[0]);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      bankKey === key
                        ? 'glass-button-primary text-white'
                        : 'glass-button text-[var(--text-secondary)]'
                    }`}
                  >
                    {CHAR_BANKS[key].label}
                  </button>
                ))}
              </div>
              {capturedCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearBank}
                  className="text-[11px] font-semibold text-rose-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Reset All ({capturedCount})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4 items-start">
              {/* Interactive Ink Pad */}
              <div className="space-y-2.5">
                <div className="relative w-full aspect-square max-w-[260px] mx-auto rounded-2xl border-2 border-[var(--glass-border-strong)] bg-white overflow-hidden shadow-inner touch-none">
                  {/* Subtle Ghost Character Watermark + Guide Lines */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center select-none">
                    <span className="text-[118px] leading-none font-serif text-slate-900/[0.06]">
                      {activeChar}
                    </span>
                  </div>
                  <div
                    className="pointer-events-none absolute left-4 right-4 border-b border-dashed border-sky-400/40"
                    style={{ top: '72%' }}
                  />
                  <div
                    className="pointer-events-none absolute left-4 right-4 border-b border-dotted border-slate-300/60"
                    style={{ top: '34%' }}
                  />
                  <canvas
                    ref={padCanvasRef}
                    width={320}
                    height={320}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    className="relative z-10 w-full h-full cursor-crosshair touch-none"
                  />
                  <div className="pointer-events-none absolute top-2.5 left-3 px-2 py-0.5 rounded-md bg-slate-900/5 text-[11px] font-bold text-slate-600">
                    Write: {activeChar}
                  </div>
                </div>

                <div className="flex items-center gap-2 max-w-[260px] mx-auto">
                  <button
                    type="button"
                    onClick={clearPad}
                    className="glass-button px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" /> Clear
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveDrawnLetter}
                    disabled={!hasStroke}
                    className="glass-button-primary flex-1 px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" /> Save & Next
                  </button>
                </div>
              </div>

              {/* Character Grid Picker */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Tap any character to draw or inspect ({activeBankChars.filter((c) => glyphMap[c]).length}/{activeBankChars.length} done)
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                  {activeBankChars.map((ch) => {
                    const saved = glyphMap[ch];
                    const isSelected = activeChar === ch;
                    return (
                      <div key={ch} className="relative group">
                        <button
                          type="button"
                          onClick={() => setActiveChar(ch)}
                          className={`w-full aspect-square rounded-xl border flex flex-col items-center justify-center text-sm font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)] ring-2 ring-[var(--accent)]/25'
                              : saved
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-[var(--text-primary)]'
                                : 'border-[var(--glass-border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {saved ? (
                            <img
                              src={saved.dataUrl}
                              alt={ch}
                              className="w-6 h-6 object-contain"
                            />
                          ) : (
                            <span>{ch}</span>
                          )}
                          <span className="text-[9px] leading-none opacity-65 mt-0.5">{ch}</span>
                        </button>
                        {saved && (
                          <button
                            type="button"
                            onClick={() => handleRemoveGlyph(ch)}
                            title={`Delete "${ch}"`}
                            className="opacity-0 group-hover:opacity-100 absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] flex items-center justify-center cursor-pointer shadow"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 1-Photo 4x4 Guided Grid Auto-Slicer + Crop/Rotate/Cleanup */}
        {tab === 'sheet' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--surface-elevated)] p-4 space-y-3">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Capture 16 real letters per sheet (A–Z, a–z, 0–9, or ગુજરાતી)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {EXTENDED_SHEET_BANKS.map((bank) => (
                  <button
                    key={bank.key}
                    type="button"
                    onClick={() => setSelectedSheetBankKey(bank.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      selectedSheetBankKey === bank.key
                        ? 'glass-button-primary text-white'
                        : 'glass-button text-[var(--text-secondary)]'
                    }`}
                  >
                    {bank.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                1. Download the 4×4 sheet for <strong>{selectedSheetBank.label}</strong> and write each character inside its box with dark ink.
                2. Upload your photo below — rotate, crop edges, and clean paper contrast before slicing into glyphs.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPrintableSheet}
                  className="glass-button px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download {selectedSheetBank.label} Sheet
                </button>
                <input
                  ref={sheetUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectRawSheetFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sheetUploadRef.current?.click()}
                  className="glass-button-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" /> {rawPhotoUrl ? 'Choose Different Photo' : 'Upload Filled Sheet Photo'}
                </button>
              </div>
            </div>

            {rawPhotoUrl && (
              <div className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--surface-elevated)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Crop className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Crop, Rotate &amp; Paper Cleanup Preview ({selectedSheetBank.label})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRotateDeg((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))}
                      className="glass-button px-2.5 py-1 text-xs inline-flex items-center gap-1"
                    >
                      <RotateCw className="w-3 h-3" /> Rotate 90° ({rotateDeg}°)
                    </button>
                    <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer glass-button px-2.5 py-1">
                      <input
                        type="checkbox"
                        checked={cleanPaper}
                        onChange={(e) => setCleanPaper(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      Clean Paper
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div className="rounded-xl overflow-hidden border border-[var(--glass-border-subtle)] bg-white flex items-center justify-center max-h-56">
                    <img
                      src={cleanPreviewUrl || rawPhotoUrl}
                      alt="Sheet cleanup preview"
                      className="max-h-56 w-auto object-contain"
                    />
                  </div>
                  <div className="space-y-2 text-xs">
                    <label className="block">
                      <span className="text-[11px] text-[var(--text-secondary)]">Contrast ({contrast})</span>
                      <input
                        type="range"
                        min={-20}
                        max={75}
                        value={contrast}
                        onChange={(e) => setContrast(Number(e.target.value))}
                        className="w-full accent-[var(--accent)]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-[var(--text-secondary)]">Brightness ({brightness})</span>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={brightness}
                        onChange={(e) => setBrightness(Number(e.target.value))}
                        className="w-full accent-[var(--accent)]"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] text-[var(--text-secondary)]">Trim Top/Bottom ({cropInset.top}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={25}
                          value={cropInset.top}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setCropInset((c) => ({ ...c, top: v, bottom: v }));
                          }}
                          className="w-full accent-[var(--accent)]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-[var(--text-secondary)]">Trim Sides ({cropInset.left}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={25}
                          value={cropInset.left}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setCropInset((c) => ({ ...c, left: v, right: v }));
                          }}
                          className="w-full accent-[var(--accent)]"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRawPhotoUrl('');
                      setCleanPreviewUrl('');
                    }}
                    className="glass-button px-3 py-1.5 text-xs"
                  >
                    Discard Photo
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleExtractPreparedSheet}
                    className="glass-button-primary px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{busy ? 'Slicing Glyphs...' : `Extract 16 Glyphs (${selectedSheetBank.label})`}</span>
                  </button>
                </div>
              </div>
            )}

            {capturedCount > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Saved Real Glyphs ({capturedCount})
                </div>
                <div className="grid grid-cols-8 sm:grid-cols-10 gap-2 max-h-48 overflow-y-auto p-1">
                  {Object.values(glyphMap).map((g) => (
                    <div
                      key={g.char}
                      className="rounded-xl border border-[var(--glass-border)] bg-white p-1.5 flex flex-col items-center gap-1 shadow-xs"
                    >
                      <img src={g.dataUrl} alt={g.char} className="w-7 h-7 object-contain" />
                      <span className="text-[10px] font-bold text-slate-600">{g.char}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Personal Signature Pad */}
        {tab === 'sign' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Stamp className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Sign Once — Automatically Stamped on Every A4, Story &amp; Polaroid Export</span>
              </div>
              {glyphMap[SIGNATURE_GLYPH_KEY] && (
                <button
                  type="button"
                  onClick={() => handleRemoveGlyph(SIGNATURE_GLYPH_KEY)}
                  className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                >
                  Remove Saved Signature
                </button>
              )}
            </div>

            {glyphMap[SIGNATURE_GLYPH_KEY] && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border)]">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Active Signature Stamp:
                </span>
                <img
                  src={glyphMap[SIGNATURE_GLYPH_KEY].dataUrl}
                  alt="Saved signature"
                  className="h-10 object-contain rounded bg-white px-2 py-1 border border-black/10"
                />
              </div>
            )}

            <div className="relative w-full max-w-[440px] h-[160px] mx-auto rounded-2xl border-2 border-[var(--glass-border-strong)] bg-white overflow-hidden shadow-inner touch-none">
              <div
                className="pointer-events-none absolute left-5 right-5 border-b border-dashed border-sky-400/50"
                style={{ top: '76%' }}
              />
              <canvas
                ref={padCanvasRef}
                width={460}
                height={170}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="relative z-10 w-full h-full cursor-crosshair touch-none"
              />
              <div className="pointer-events-none absolute top-2.5 left-3 px-2 py-0.5 rounded-md bg-slate-900/5 text-[11px] font-bold text-slate-600 flex items-center gap-1">
                <PenTool className="w-3 h-3" /> Sign freely above line
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 max-w-[440px] mx-auto">
              <button
                type="button"
                onClick={clearPad}
                className="glass-button px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" /> Clear
              </button>
              <button
                type="button"
                onClick={handleSaveSignature}
                disabled={!hasStroke}
                className="glass-button-primary flex-1 px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" /> Save Signature Stamp
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: Upload Handwriting Photo (AI Vision Recognition + Offline Cutouts) */}
        {tab === 'photo' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent)]/[0.06] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>AI Handwriting Learner — Upload 1 Photo</span>
                </span>
                <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent)]/12 text-[var(--accent)]">
                  English &amp; ગુજરાતી
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Upload any clear photo of your notebook page. AI reads your handwriting style, extracts your individual letters into real pen glyphs, and lets Voice Diary write straight into your handwriting.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => casualPhotoRef.current?.click()}
                  className="glass-button-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 text-white cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" /> {busy ? 'AI Reading Handwriting...' : 'Upload & Analyze Handwriting Photo'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('sheet')}
                  className="glass-button px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 text-[var(--accent)] cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" /> Guided 4×4 Sheet →
                </button>
              </div>
            </div>

            {aiRecognition && (
              <div className="p-3.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--surface-elevated)] space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>
                      {aiRecognition.mode === 'ai'
                        ? `AI Recognized ${aiRecognition.extractedCount} Letters (${aiRecognition.detectedLanguage})`
                        : 'Local Handwriting & Stroke Analyzer'}
                    </span>
                  </span>
                  {aiRecognition.extractedCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-semibold text-[10.5px]">
                      Saved to My Pen
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-[var(--text-secondary)]">{aiRecognition.styleSummary}</p>
                {aiRecognition.transcribedText && (
                  <div className="p-2.5 rounded-xl bg-black/15 border border-[var(--glass-border-subtle)] text-[11.5px] whitespace-pre-line font-indic">
                    <span className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-0.5">
                      AI Read From Photo
                    </span>
                    {aiRecognition.transcribedText}
                  </div>
                )}
              </div>
            )}

            {offlineCutouts.length > 0 && (
              <div className="p-3.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--surface-elevated)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Extracted Ink Letters ({offlineCutouts.length}) — Label any cutout to train
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveOfflineCutouts}
                    className="glass-button-primary px-3 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    Save Labeled Letters
                  </button>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto p-0.5">
                  {offlineCutouts.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[var(--glass-border-subtle)] bg-white p-1.5 flex flex-col items-center gap-1"
                    >
                      <img src={c.dataUrl} alt="Ink cutout" className="w-8 h-8 object-contain" />
                      <input
                        type="text"
                        maxLength={3}
                        value={c.label}
                        placeholder="char"
                        aria-label="Label extracted handwriting glyph"
                        onChange={(e) =>
                          setOfflineCutouts((prev) =>
                            prev.map((item) => (item.id === c.id ? { ...item, label: e.target.value } : item))
                          )
                        }
                        className="w-full text-center text-xs font-bold text-slate-900 bg-slate-100 rounded px-1 py-0.5 border border-slate-300 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {profile.thumbUrl && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border)]">
                <img
                  src={profile.thumbUrl}
                  alt="Saved handwriting sample"
                  className="w-16 h-12 rounded-lg object-cover border border-black/15"
                />
                <div className="text-xs min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">
                    {profile.profileName || 'Saved Notebook Ink'}
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    Saved ink color + slant angle applied automatically across notebook pages.
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)] font-semibold">Pen Slant Angle</span>
                  <span className="font-mono-num text-[var(--accent)] font-bold">
                    {profile.slantDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-9}
                  max={6}
                  step={0.5}
                  value={profile.slantDeg}
                  onChange={(e) => onUpdateProfile({ slantDeg: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>

              <div className="p-3 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)] font-semibold">Script Size</span>
                  <span className="font-mono-num text-[var(--accent)] font-bold">
                    {Math.round(profile.lineScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.25}
                  step={0.05}
                  value={profile.lineScale}
                  onChange={(e) => onUpdateProfile({ lineScale: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <input
                ref={casualPhotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleCasualPhoto(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({
                    inkColor: '#1e3a8a',
                    slantDeg: -4,
                    letterSpacing: 0.4,
                    lineScale: 1,
                    thumbUrl: undefined,
                  })
                }
                className="glass-button px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Calibration
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-[var(--glass-border)]">
          <button
            type="button"
            onClick={onClose}
            className="glass-button px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </GlassModal>
  );
};
