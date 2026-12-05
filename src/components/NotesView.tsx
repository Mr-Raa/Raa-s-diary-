import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Award,
  BookHeart,
  BookOpen,
  CheckSquare,
  Clock,
  Download,
  Edit3,
  FileText,
  Heart,
  Languages,
  Lock,
  Mic,
  MicOff,
  Moon,
  Palette,
  PenTool,
  Pin,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  Search,
  Smile,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type { BootstrapData } from '../api/client';
import { api } from '../api/client';
import type { Category, DiaryEntryType, DiaryLogEntry, HandwritingProfileRecord, NoteItem } from '../types';
import { formatDateReadable, formatTimeDisplay } from '../utils/dateLogic';
import {
  type ExportPreset,
  formatVoiceTranscriptSmart,
  type GlyphRecord,
  loadHandwritingGlyphMap,
  renderHandwrittenSheetToCanvas,
  type SealStampStyle,
} from '../utils/handwritingEngine';
import type { PageOrientation, PageSizeKey } from '../utils/handwritingPagination';
import { getDefaultVoiceLang, t, VOICE_LANGUAGES, type VoiceLangCode } from '../utils/i18n';
import {
  type IndicPhoneticTarget,
  transliterateCompletedWordOnSpace,
  transliterateRomanToGujarati,
  transliterateRomanToHindi,
} from '../utils/indicTransliteration';
import { exportHandwrittenPdf } from '../utils/pdfExport';
import { GlassModal } from './GlassModal';
import { GlassSelect } from './GlassSelect';
import { KeepsakeBookModal } from './KeepsakeBookModal';
import { GlassEmptyState, LiquidGlassSegmented } from './LiquidGlass';
import { HandwrittenLiveCanvas, mapPaperClassToStyle, OwnHandwritingStudioModal, type StudioTab } from './OwnHandwritingStudio';
import { PrivacyLockModal } from './PrivacyLockModal';

interface NotesViewProps {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  externalOpenHandwriting?: boolean;
  onClearExternalHandwriting?: () => void;
}

const CATEGORIES: Category[] = ['Personal', 'Study', 'Work', 'Health', 'Exercise', 'Learning', 'Family', 'Other'];
const MOODS = ['Energized', 'Focused', 'Calm', 'Happy', 'Tired', 'Stressed'];

const DIARY_FONT_OPTIONS = [
  { id: 'sans' as const, label: 'Clean Sans', family: '"Plus Jakarta Sans", "Noto Sans Gujarati", "Noto Sans Devanagari", system-ui, sans-serif', skewed: false },
  { id: 'serif' as const, label: 'Editorial Serif', family: '"Fraunces", "Cormorant Garamond", "Noto Sans Gujarati", Georgia, serif', skewed: false },
  { id: 'indic' as const, label: 'Gujarati & Indic', family: '"Noto Sans Gujarati", "Noto Sans Devanagari", "Manrope", sans-serif', skewed: false },
  { id: 'mono' as const, label: 'Typewriter Mono', family: '"JetBrains Mono", "Noto Sans Gujarati", monospace', skewed: false },
  { id: 'script' as const, label: 'Cursive Script', family: '"Bradley Hand", "Segoe Script", "Cormorant Garamond", "Noto Sans Gujarati", cursive', skewed: true },
];
type DiaryFontId = (typeof DIARY_FONT_OPTIONS)[number]['id'];

function getCurrentHHmm(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export const NotesView: React.FC<NotesViewProps> = ({
  data,
  onRefresh,
  externalOpenHandwriting = false,
  onClearExternalHandwriting,
}) => {
  const [tab, setTab] = useState<'Diary' | 'Notes'>('Diary');
  const [diarySubTab, setDiarySubTab] = useState<'Story' | 'TimeLog'>('Story');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NoteItem | null>(null);

  // Note form
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<Category>('Personal');
  const [tagsRaw, setTagsRaw] = useState('');
  const [linkedDate, setLinkedDate] = useState(data.today);

  // Diary & Time-Log state
  const [jDate, setJDate] = useState(data.today);
  const existingJournal = data.journals.find((j) => j.date === jDate);
  const [jTitle, setJTitle] = useState(existingJournal?.title || '');
  const [jEntryType, setJEntryType] = useState<DiaryEntryType>(existingJournal?.entryType || 'text');
  const [jMood, setJMood] = useState(existingJournal?.mood || 'Focused');
  const [jReflection, setJReflection] = useState(existingJournal?.reflection || '');
  const [jOriginalTranscript, setJOriginalTranscript] = useState(existingJournal?.originalTranscript || '');
  const [jEditedText, setJEditedText] = useState(existingJournal?.editedText || '');
  const [jTagsRaw, setJTagsRaw] = useState((existingJournal?.tags || []).join(', '));
  const [jAchievements, setJAchievements] = useState(existingJournal?.achievements || '');
  const [jGratitude, setJGratitude] = useState(existingJournal?.gratitude || '');
  const [jMsg, setJMsg] = useState('');
  const [isSavingJournal, setIsSavingJournal] = useState(false);

  // Undo / Redo for reflection editing + Journal search/filter
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const [diarySearch, setDiarySearch] = useState('');
  const [diaryTypeFilter, setDiaryTypeFilter] = useState<'all' | DiaryEntryType>('all');
  const [noteArchiveTab, setNoteArchiveTab] = useState<'active' | 'archived'>('active');
  const [noteAssistBusy, setNoteAssistBusy] = useState(false);
  const [noteAssistOutput, setNoteAssistOutput] = useState<{ text: string; tasks?: string[] } | null>(null);

  // Local draft auto-recovery
  React.useEffect(() => {
    const draftKey = `raas_diary_draft_${jDate}`;
    const found = data.journals.find((j) => j.date === jDate);
    undoStackRef.current = [];
    redoStackRef.current = [];
    if (found) {
      setJTitle(found.title || '');
      setJEntryType(found.entryType || 'text');
      setJMood(found.mood || 'Focused');
      setJReflection(found.reflection || '');
      setJOriginalTranscript(found.originalTranscript || '');
      setJEditedText(found.editedText || '');
      setJTagsRaw((found.tags || []).join(', '));
      setJAchievements(found.achievements || '');
      setJGratitude(found.gratitude || '');
    } else {
      const savedDraft = localStorage.getItem(draftKey);
      if (savedDraft) {
        setJReflection(savedDraft);
      } else {
        setJReflection('');
      }
      setJTitle('');
      setJEntryType('text');
      setJOriginalTranscript('');
      setJEditedText('');
      setJTagsRaw('');
      setJMood('Focused');
      setJAchievements('');
      setJGratitude('');
    }
    setJMsg('');
  }, [jDate, data.journals]);

  // Auto-save draft on type + push undo snapshot (+ optional live phonetic script conversion)
  const handleReflectionChange = (rawVal: string, applyPhonetic = false) => {
    const val =
      applyPhonetic && phoneticMode !== 'off'
        ? transliterateCompletedWordOnSpace(jReflection, rawVal, phoneticMode)
        : rawVal;
    if (val !== jReflection) {
      undoStackRef.current = [...undoStackRef.current.slice(-24), jReflection];
      redoStackRef.current = [];
    }
    setJReflection(val);
    try {
      localStorage.setItem(`raas_diary_draft_${jDate}`, val);
    } catch {}
  };

  const handleUndoReflection = () => {
    const last = undoStackRef.current.pop();
    if (last === undefined) return;
    redoStackRef.current.push(jReflection);
    setJReflection(last);
  };

  const handleRedoReflection = () => {
    const next = redoStackRef.current.pop();
    if (next === undefined) return;
    undoStackRef.current.push(jReflection);
    setJReflection(next);
  };

  // Time-stamped diary entry form ("Ketla vage su karyu")
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<DiaryLogEntry | null>(null);
  const [logTime, setLogTime] = useState(() => getCurrentHHmm(data.settings.timezone));
  const [logTitle, setLogTitle] = useState('');
  const [logActivity, setLogActivity] = useState('');
  const [logCategory, setLogCategory] = useState<Category>('Personal');
  const [logMood, setLogMood] = useState('Calm');
  const [logEnergy, setLogEnergy] = useState(4);
  const [quickTime, setQuickTime] = useState(() => getCurrentHHmm(data.settings.timezone));
  const [quickTitle, setQuickTitle] = useState('');
  const [quickActivity, setQuickActivity] = useState('');
  const [quickCategory, setQuickCategory] = useState<Category>('Personal');

  // Keepsake & Privacy Lock State
  const [keepsakeOpen, setKeepsakeOpen] = useState(false);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(() => localStorage.getItem('raas_diary_locked') === 'true');
  const [savedPin, setSavedPin] = useState(() => localStorage.getItem('raas_diary_pin') || '1234');
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('');
  const [voiceLang, setVoiceLang] = useState<VoiceLangCode>(() =>
    getDefaultVoiceLang(data.settings.language)
  );
  const [phoneticMode, setPhoneticModeState] = useState<'off' | IndicPhoneticTarget>(() => {
    try {
      const saved = localStorage.getItem('raas_diary_writing_script');
      if (saved === 'gu' || saved === 'hi') return saved;
    } catch {}
    return 'off';
  });

  const setPhoneticMode = (next: 'off' | IndicPhoneticTarget | ((prev: 'off' | IndicPhoneticTarget) => 'off' | IndicPhoneticTarget)) => {
    setPhoneticModeState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      try {
        localStorage.setItem('raas_diary_writing_script', resolved);
      } catch {}
      return resolved;
    });
  };

  const applyPhoneticInput = (prevVal: string, nextVal: string): string =>
    phoneticMode !== 'off'
      ? transliterateCompletedWordOnSpace(prevVal, nextVal, phoneticMode)
      : nextVal;

  useEffect(() => {
    setVoiceLang(getDefaultVoiceLang(data.settings.language));
  }, [data.settings.language]);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [saveLocalAudioOptIn, setSaveLocalAudioOptIn] = useState(false);
  const [localAudioUrl, setLocalAudioUrl] = useState('');
  const [compareVoiceView, setCompareVoiceView] = useState(false);
  const [aiJournalBusy, setAiJournalBusy] = useState(false);
  const [aiSummaryBox, setAiSummaryBox] = useState('');
  const recognitionRef = useRef<{ stop?: () => void; abort?: () => void } | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  useEffect(() => {
    if (!voiceRecording) {
      setVoiceSeconds(0);
      return;
    }
    const id = window.setInterval(() => setVoiceSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [voiceRecording]);

  // Handwriting Photo Profile & Notebook Paper Studio
  type PaperStyle = 'paper-white-ruled' | 'paper-cream' | 'paper-muji' | 'paper-obsidian' | 'paper-vintage' | 'paper-plain';
  interface HandwritingProfile {
    profileName: string;
    thumbUrl: string;
    inkColor: string;
    slantDeg: number;
    letterSpacing: number;
    lineScale: number;
    paperStyle: PaperStyle;
  }
  const [hwProfile, setHwProfile] = useState<HandwritingProfile>(() => {
    try {
      const saved = localStorage.getItem('raas_hw_profile_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          letterSpacing: 0.4,
          lineScale: 1,
          ...parsed,
        };
      }
    } catch {}
    return {
      profileName: 'Own Pen Studio',
      thumbUrl: '',
      inkColor: '#1e3a8a',
      slantDeg: -4,
      letterSpacing: 0.4,
      lineScale: 1,
      paperStyle: 'paper-white-ruled',
    };
  });
  const [hwScannerOpen, setHwScannerOpen] = useState(false);
  const [hwInitialTab, setHwInitialTab] = useState<StudioTab>('photo');

  useEffect(() => {
    if (externalOpenHandwriting) {
      setTab('Diary');
      setDiarySubTab('Story');
      setHwInitialTab('photo');
      setHwScannerOpen(true);
      onClearExternalHandwriting?.();
    }
  }, [externalOpenHandwriting, onClearExternalHandwriting]);
  const [glyphMap, setGlyphMap] = useState<Record<string, GlyphRecord>>({});
  const [exportPreset, setExportPreset] = useState<ExportPreset>('a4');
  const [pageSize, setPageSize] = useState<PageSizeKey>(
    data.settings.defaultPageSize === 'Letter' ? 'letter' : 'a4'
  );
  const [pageOrientation, setPageOrientation] = useState<PageOrientation>('portrait');
  const [pageMarginMm, setPageMarginMm] = useState<number>(18);
  const [pageFontSize, setPageFontSize] = useState<number>(24);
  const [editorZoomPct, setEditorZoomPct] = useState<75 | 100 | 125>(100);
  const [showDateHeader, setShowDateHeader] = useState(true);
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const [pdfCustomName, setPdfCustomName] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    const def = data.handwritingProfiles.find((p) => p.isDefault) || data.handwritingProfiles[0];
    return data.settings.defaultHandwritingProfileId || def?.id || '';
  });
  const [sheetViewMode, setSheetViewMode] = useState<'write' | 'live-ink'>('write');
  const [diaryFontStyle, setDiaryFontStyle] = useState<DiaryFontId>(() => {
    try {
      const saved = localStorage.getItem('raa_diary_font_style') as DiaryFontId | null;
      if (saved && DIARY_FONT_OPTIONS.some((f) => f.id === saved)) return saved;
    } catch {
      // ignore storage error
    }
    return 'sans';
  });
  const activeDiaryFont = DIARY_FONT_OPTIONS.find((f) => f.id === diaryFontStyle) || DIARY_FONT_OPTIONS[0];
  const [sealStyle, setSealStyle] = useState<SealStampStyle>('crest');
  const [exportingPng, setExportingPng] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [aiToolsOpen, setAiToolsOpen] = useState(false);
  const [searchDrawerOpen, setSearchDrawerOpen] = useState(false);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [authPreparedBy, setAuthPreparedBy] = useState(() => data.user?.name || 'Raa');
  const [authShowDisclosure, setAuthShowDisclosure] = useState(true);
  const [issuedDocRecord, setIssuedDocRecord] = useState<{
    docId: string;
    contentSha256: string;
    status: 'active' | 'revoked';
    createdAt: string;
  } | null>(null);
  const [issuingDocId, setIssuingDocId] = useState(false);

  const activeAuthenticity = authEnabled
    ? {
        enabled: true,
        preparedBy: authPreparedBy.trim() || data.user?.name || 'Raa',
        documentId: issuedDocRecord?.docId || `RAA-${jDate.replace(/-/g, '')}-PREVIEW`,
        creationDate: formatDateReadable(jDate, data.settings.dateFormat),
        showDisclosure: authShowDisclosure,
        blankPhysicalSignature: true,
        verificationHashPrefix: issuedDocRecord?.contentSha256?.slice(0, 12),
      }
    : undefined;

  const handleIssueDocumentId = async () => {
    setIssuingDocId(true);
    try {
      const res = await api.post<{
        record: {
          docId: string;
          contentSha256: string;
          status: 'active' | 'revoked';
          createdAt: string;
        };
      }>('/api/documents/verifications', {
        preparedBy: authPreparedBy.trim() || data.user?.name || 'Raa',
        title: jTitle.trim() || "Raa's Personal Diary",
        content: jReflection,
      });
      if (res.record) {
        setIssuedDocRecord(res.record);
        setAuthEnabled(true);
      }
    } catch {
      // ignore offline
    } finally {
      setIssuingDocId(false);
    }
  };

  const handleRevokeDocumentId = async () => {
    if (!issuedDocRecord) return;
    try {
      await api.post(`/api/documents/${encodeURIComponent(issuedDocRecord.docId)}/revoke`, {});
      setIssuedDocRecord({ ...issuedDocRecord, status: 'revoked' });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!activeProfileId && data.handwritingProfiles.length > 0) {
      const def = data.handwritingProfiles.find((p) => p.isDefault) || data.handwritingProfiles[0];
      if (def) setActiveProfileId(def.id);
    }
  }, [data.handwritingProfiles, activeProfileId]);

  useEffect(() => {
    loadHandwritingGlyphMap()
      .then((localMap) => {
        const merged = { ...localMap };
        const profileGlyphs = activeProfileId
          ? data.handwritingGlyphs.filter((g) => g.profileId === activeProfileId)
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
  }, [activeProfileId, data.handwritingGlyphs]);

  const updateHwProfile = (patch: Partial<HandwritingProfile>) => {
    setHwProfile((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('raas_hw_profile_v2', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleCleanVoiceText = () => {
    const cleaned = formatVoiceTranscriptSmart(jReflection);
    if (cleaned) {
      handleReflectionChange(cleaned);
      setVoiceStatus('Formatted spacing, capitals & punctuation cleanly');
      window.setTimeout(() => setVoiceStatus(''), 2400);
    }
  };

  const exportHandwrittenPng = async (presetOverride?: ExportPreset) => {
    const activePreset = presetOverride || exportPreset;
    setExportingPng(true);
    try {
      const canvas = document.createElement('canvas');
      await renderHandwrittenSheetToCanvas(canvas, {
        text: jReflection,
        dateLabel: formatDateReadable(jDate, data.settings.dateFormat),
        moodLabel: jMood,
        titleLabel: "Raa's Personal Diary",
        paperStyle: mapPaperClassToStyle(hwProfile.paperStyle),
        preset: activePreset,
        profile: {
          inkColor: hwProfile.inkColor,
          slantDeg: hwProfile.slantDeg,
          letterSpacing: hwProfile.letterSpacing,
          lineScale: hwProfile.lineScale,
          thumbUrl: hwProfile.thumbUrl,
        },
        glyphMap,
        sealStyle,
        authenticity: activeAuthenticity,
      });

      const a = document.createElement('a');
      a.download = `Raas-Diary-${jDate}-${activePreset}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    } finally {
      setExportingPng(false);
    }
  };

  const handleSelectSqlProfile = (p: HandwritingProfileRecord) => {
    setActiveProfileId(p.id);
    updateHwProfile({
      profileName: p.name,
      inkColor: p.inkColor,
      slantDeg: p.slantDeg,
      letterSpacing: p.letterSpacing,
      lineScale: p.lineScale,
      thumbUrl: p.thumbUrl || '',
    });
    setPageSize(p.pageSize);
    setPageOrientation(p.orientation);
    setPageMarginMm(p.marginMm);
    setPageFontSize(p.fontSize);
  };

  const exportHandwrittenPdfNow = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const res = await exportHandwrittenPdf({
        title: jTitle.trim() || "Raa's Personal Diary",
        dateLabel: formatDateReadable(jDate, data.settings.dateFormat),
        moodLabel: jMood,
        text: jReflection || 'Write your daily reflection here...',
        gratitude: jGratitude,
        achievements: jAchievements,
        paperStyle: hwProfile.paperStyle,
        pageSize,
        orientation: pageOrientation,
        marginMm: pageMarginMm,
        fontSize: pageFontSize,
        lineScale: hwProfile.lineScale,
        inkColor: hwProfile.inkColor,
        slantDeg: hwProfile.slantDeg,
        letterSpacing: hwProfile.letterSpacing,
        showDateHeader,
        showPageNumbers,
        glyphMap,
        sealStyle,
        authorLabel: data.user.name,
        filename: pdfCustomName || `mydayos-diary-${jDate}`,
      });
      await api.post('/api/exports', {
        exportType: 'handwritten_diary_page',
        filename: res.filename,
        format: 'pdf',
        entryCount: res.pageCount,
      });
      setVoiceStatus(`Downloaded ${res.filename} (${res.pageCount} page${res.pageCount === 1 ? '' : 's'})`);
      window.setTimeout(() => setVoiceStatus(''), 3200);
      await onRefresh();
    } catch (err) {
      setVoiceStatus(`PDF export failed: ${(err as Error).message}`);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleJournalAiAssist = async (
    action:
      | 'cleanup_preserve_meaning'
      | 'suggest_title'
      | 'summarize'
      | 'translate_gujarati'
      | 'translate_hindi'
      | 'translate_english'
  ) => {
    const srcText = jReflection.trim() || jOriginalTranscript.trim();
    if (!srcText || aiJournalBusy) return;
    setAiJournalBusy(true);
    try {
      const res = await api.post<{ result: string; mode: string }>('/api/ai/journal-assist', {
        text: srcText,
        action,
        languageHint: voiceLang,
      });
      if (action === 'suggest_title' && res.result) {
        setJTitle(res.result);
      } else if (action === 'summarize' && res.result) {
        setAiSummaryBox(res.result);
      } else if (action === 'cleanup_preserve_meaning' && res.result) {
        if (!jOriginalTranscript.trim()) setJOriginalTranscript(jReflection);
        setJEditedText(res.result);
        handleReflectionChange(res.result);
        setCompareVoiceView(true);
      } else if (res.result) {
        handleReflectionChange(res.result);
      }
      setVoiceStatus(
        res.mode === 'offline-fallback'
          ? 'Formatted locally (connect Gemini API key on server for AI translation)'
          : 'AI Journal Assist applied — Original preserved'
      );
      window.setTimeout(() => setVoiceStatus(''), 3000);
    } finally {
      setAiJournalBusy(false);
    }
  };

  const handleNoteAiAssist = async (action: 'summarize' | 'action_items' | 'clean_structure' | 'polish_grammar') => {
    if (!content.trim() || noteAssistBusy) return;
    setNoteAssistBusy(true);
    try {
      const res = await api.post<{ result: string; tasks?: string[] }>('/api/ai/note-assist', {
        title,
        content,
        action,
      });
      if (action === 'clean_structure' || action === 'polish_grammar') {
        setContent(res.result);
      }
      setNoteAssistOutput({ text: res.result, tasks: res.tasks });
    } finally {
      setNoteAssistBusy(false);
    }
  };

  const stopRecordingInternal = (cancelDiscard = false) => {
    try {
      if (cancelDiscard) {
        recognitionRef.current?.abort?.();
      } else {
        recognitionRef.current?.stop?.();
      }
    } catch {}
    try {
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        if (cancelDiscard) audioChunksRef.current = [];
        mediaRecRef.current.stop();
      }
    } catch {}
    setVoiceRecording(false);
  };

  const toggleVoiceRecording = async () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceStatus('Browser speech recognition is unavailable here. You can still type or paste in Gujarati, Hindi, or English.');
      return;
    }

    if (voiceRecording) {
      stopRecordingInternal(false);
      return;
    }

    try {
      if (saveLocalAudioOptIn && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const mr = new MediaRecorder(stream);
          audioChunksRef.current = [];
          mr.ondataavailable = (ev) => {
            if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
          };
          mr.onstop = () => {
            stream.getTracks().forEach((t) => t.stop());
            if (audioChunksRef.current.length > 0) {
              const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
              setLocalAudioUrl(URL.createObjectURL(blob));
            }
          };
          mediaRecRef.current = mr;
          mr.start();
        } catch {
          // Proceed cleanly with transcript-only recognition
        }
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      recognitionRef.current = rec;
      rec.lang = voiceLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      const activeVoiceLabel = VOICE_LANGUAGES.find((v) => v.code === voiceLang)?.label || voiceLang;
      setVoiceRecording(true);
      setJEntryType('voice');
      setVoiceStatus(`Listening (${activeVoiceLabel})...`);

      rec.onresult = (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
        const spoken = (e.results[0]?.[0]?.transcript || '').trim();
        stopRecordingInternal(false);
        if (spoken) {
          setJOriginalTranscript((prev) => (prev ? `${prev}\n${spoken}` : spoken));
          handleReflectionChange(jReflection ? `${jReflection}\n${spoken}` : spoken);
          if (Object.keys(glyphMap).length > 0) {
            setSheetViewMode('live-ink');
            setVoiceStatus('Spoken words written into your own handwriting!');
            window.setTimeout(() => setVoiceStatus(''), 2600);
          } else {
            setVoiceStatus('');
          }
        } else {
          setVoiceStatus('');
        }
      };
      rec.onerror = () => {
        stopRecordingInternal(false);
        setVoiceStatus('Microphone access ended or timed out.');
      };
      rec.onend = () => {
        setVoiceRecording(false);
      };
      rec.start();
    } catch {
      setVoiceRecording(false);
      setVoiceStatus('Unable to start microphone in this browser.');
    }
  };

  const handleToggleLock = () => {
    if (isLocked) {
      setLockModalOpen(true);
    } else {
      localStorage.setItem('raas_diary_locked', 'true');
      setIsLocked(true);
    }
  };

  const handleUnlockSuccess = () => {
    localStorage.removeItem('raas_diary_locked');
    setIsLocked(false);
    setLockModalOpen(false);
  };

  const logsForDate = useMemo(
    () =>
      data.diaryLogs
        .filter((l) => l.date === jDate)
        .sort((a, b) => a.entryTime.localeCompare(b.entryTime)),
    [data.diaryLogs, jDate]
  );

  const filteredNotes = useMemo(() => {
    const q = search.toLowerCase().trim();
    return data.notes
      .filter((n) => (noteArchiveTab === 'archived' ? Boolean(n.archived) : !n.archived))
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
      );
  }, [data.notes, search, noteArchiveTab]);

  const filteredJournalHistory = useMemo(() => {
    const q = diarySearch.toLowerCase().trim();
    return [...(data.journals || [])]
      .filter((j) => (diaryTypeFilter === 'all' ? true : (j.entryType || 'text') === diaryTypeFilter))
      .filter(
        (j) =>
          !q ||
          j.date.includes(q) ||
          (j.title || '').toLowerCase().includes(q) ||
          j.reflection.toLowerCase().includes(q) ||
          (j.originalTranscript || '').toLowerCase().includes(q) ||
          (j.editedText || '').toLowerCase().includes(q) ||
          (j.tags || []).some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.journals, diarySearch, diaryTypeFilter]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setCategory('Personal');
    setTagsRaw('');
    setLinkedDate(data.today);
    setModalOpen(true);
  };

  const openEdit = (n: NoteItem) => {
    setEditing(n);
    setTitle(n.title);
    setContent(n.content);
    setCategory(n.category);
    setTagsRaw(n.tags.join(', '));
    setLinkedDate(n.linkedDate || '');
    setModalOpen(true);
  };

  const openEditLog = (entry: DiaryLogEntry) => {
    setEditingLog(entry);
    setLogTime(entry.entryTime);
    setLogTitle(entry.title);
    setLogActivity(entry.activity);
    setLogCategory(entry.category);
    setLogMood(entry.mood);
    setLogEnergy(entry.energy);
    setLogModalOpen(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      content,
      category,
      tags: tagsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      pinned: editing?.pinned ?? false,
      linkedDate: linkedDate || null,
    };
    if (editing) {
      await api.put(`/api/notes/${editing.id}`, payload);
    } else {
      await api.post('/api/notes', payload);
    }
    setModalOpen(false);
    await onRefresh();
  };

  const handleQuickAddDiaryLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickActivity.trim()) return;
    await api.post('/api/diary-logs', {
      date: jDate,
      entryTime: quickTime || getCurrentHHmm(data.settings.timezone),
      title: quickTitle.trim(),
      activity: quickActivity.trim(),
      category: quickCategory,
      mood: jMood || 'Calm',
      energy: 4,
    });
    setQuickTitle('');
    setQuickActivity('');
    setQuickTime(getCurrentHHmm(data.settings.timezone));
    await onRefresh();
  };

  const handleSaveEditLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLog || !logActivity.trim()) return;
    await api.put(`/api/diary-logs/${editingLog.id}`, {
      date: editingLog.date,
      entryTime: logTime,
      title: logTitle.trim(),
      activity: logActivity.trim(),
      category: logCategory,
      mood: logMood,
      energy: logEnergy,
    });
    setLogModalOpen(false);
    await onRefresh();
  };

  const handleSaveJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setJMsg('');
    setIsSavingJournal(true);
    try {
      const tags = jTagsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.post('/api/journals', {
        date: jDate,
        title: jTitle.trim(),
        entryType: sheetViewMode === 'live-ink' ? 'handwriting' : jEntryType,
        mood: jMood,
        reflection: jReflection,
        originalTranscript: jOriginalTranscript,
        editedText: jEditedText || jReflection,
        handwritingProfileId: activeProfileId,
        tags,
        achievements: jAchievements,
        gratitude: jGratitude,
        explicitHistoricalEdit: jDate < data.today,
      });
      setJMsg('Daily diary saved.');
      await onRefresh();
    } catch (err) {
      setJMsg(err instanceof Error ? err.message : 'Failed to save diary.');
    } finally {
      setIsSavingJournal(false);
    }
  };

  const activeWorkspaceTab: 'story' | 'timelog' | 'notes' =
    tab === 'Notes' ? 'notes' : diarySubTab === 'TimeLog' ? 'timelog' : 'story';

  const handleWorkspaceTabChange = (val: string) => {
    if (val === 'notes') {
      setTab('Notes');
    } else if (val === 'timelog') {
      setTab('Diary');
      setDiarySubTab('TimeLog');
    } else {
      setTab('Diary');
      setDiarySubTab('Story');
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Calm Single-Row Editorial Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Diary &amp; Notes</h1>
          <p className="hidden sm:block text-xs text-[var(--text-secondary)] mt-0.5">
            Speak in any language, write in your recognized handwriting, or jot daily notes.
          </p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {tab === 'Diary' && diarySubTab === 'Story' && (
            <button
              type="button"
              onClick={() => setSearchDrawerOpen((v) => !v)}
              aria-label="Search past diary entries"
              title="Search past entries"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                searchDrawerOpen || diarySearch.trim() || diaryTypeFilter !== 'all'
                  ? 'glass-button-primary text-white'
                  : 'liquid-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {tab === 'Diary' && (
            <input
              id="diary-date"
              type="date"
              aria-label="Diary date"
              value={jDate}
              onChange={(e) => setJDate(e.target.value)}
              className="liquid-glass-pill px-3 py-1.5 text-xs font-mono-num text-[var(--text-primary)] bg-transparent focus:outline-none cursor-pointer"
            />
          )}

          <button
            type="button"
            onClick={() => setKeepsakeOpen(true)}
            className="liquid-glass-pill px-3 py-2 text-xs font-semibold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300 min-h-[36px] shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Book / PDF</span>
            <span className="sm:hidden">PDF</span>
          </button>

          <button
            type="button"
            onClick={handleToggleLock}
            className="liquid-glass-pill w-9 h-9 sm:w-auto sm:px-3 flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer text-amber-600 dark:text-amber-300"
            title={isLocked ? 'Diary is Locked' : 'Lock Diary'}
            aria-label={isLocked ? 'Unlock Diary' : 'Lock Diary'}
          >
            {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isLocked ? 'Locked' : 'Lock'}</span>
          </button>

          {tab === 'Notes' && (
            <button
              type="button"
              onClick={openCreate}
              className="glass-button-primary px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 min-h-[36px] shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Note</span>
            </button>
          )}
        </div>
      </div>

      {/* ONE Clean Unified Switch: Diary | Timeline | Notes */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LiquidGlassSegmented
          value={activeWorkspaceTab}
          onChange={handleWorkspaceTabChange}
          label="Diary and Notes view"
          options={[
            { value: 'story', label: 'Diary' },
            { value: 'timelog', label: 'Timeline' },
            { value: 'notes', label: 'Notes' },
          ]}
        />
        {tab === 'Diary' && (
          <div className="text-[11px] text-[var(--text-muted)] hidden sm:block">
            {diarySubTab === 'Story'
              ? `${Object.keys(glyphMap).length} trained own pen glyphs · ${formatDateReadable(jDate, data.settings.dateFormat)}`
              : `${logsForDate.length} logged moments today`}
          </div>
        )}
      </div>

      {tab === 'Diary' ? (
        isLocked ? (
          <div className="p-8 sm:p-12 rounded-3xl liquid-glass-panel text-center max-w-lg mx-auto space-y-4 my-8">
            <div className="w-16 h-16 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-500 shadow-inner">
              <Lock className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold tracking-tight">Personal Diary is Locked</h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Your daily reflections, time-logs, and achievements are protected by your 4-digit PIN / FaceID.
            </p>
            <button
              type="button"
              onClick={() => setLockModalOpen(true)}
              className="glass-button-primary px-6 py-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Unlock className="w-4 h-4" />
              <span>Enter PIN / FaceID to Unlock</span>
            </button>
          </div>
        ) : (
        <div className="space-y-3.5">
          {/* Sub-tab 1: Calm Liquid Glass Voice-to-Own-Handwriting Paper Studio */}
          {diarySubTab === 'Story' ? (
            <div className="space-y-3 max-w-4xl mx-auto">
              {/* Collapsible Search & Past Entries Drawer (Hidden by default so Paper is first!) */}
              {(searchDrawerOpen || diarySearch.trim() || diaryTypeFilter !== 'all') && (
                <div className="glass p-3 rounded-2xl space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={diarySearch}
                        onChange={(e) => setDiarySearch(e.target.value)}
                        placeholder="Search reflections, voice transcripts, titles, or #tags..."
                        className="glass-input w-full pl-9 pr-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(['all', 'text', 'voice', 'handwriting'] as const).map((tKey) => (
                        <button
                          key={tKey}
                          type="button"
                          onClick={() => setDiaryTypeFilter(tKey)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                            diaryTypeFilter === tKey ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-secondary)]'
                          }`}
                        >
                          {tKey}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setDiarySearch('');
                          setDiaryTypeFilter('all');
                          setSearchDrawerOpen(false);
                        }}
                        aria-label="Close diary search"
                        className="glass-button p-1.5 ml-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {(diarySearch.trim() || diaryTypeFilter !== 'all') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pt-1">
                      {filteredJournalHistory.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">No matching journal entries found.</p>
                      ) : (
                        filteredJournalHistory.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setJDate(item.date)}
                            className={`text-left p-2.5 rounded-xl border transition-colors ${
                              item.date === jDate
                                ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                                : 'border-[var(--glass-border-subtle)] bg-[var(--surface-elevated)]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span className="font-mono-num">{item.date}</span>
                              <span className="text-[10px] capitalize text-[var(--accent)]">{item.entryType || 'text'} · {item.mood}</span>
                            </div>
                            {item.title && <div className="text-xs font-medium truncate">{item.title}</div>}
                            <div className="text-[11px] text-[var(--text-muted)] line-clamp-1">{item.reflection || item.originalTranscript}</div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

            <form onSubmit={handleSaveJournal} className="glass p-3 sm:p-5 space-y-3 rounded-3xl">
              {/* Single Clean Studio Strip: Own Pen AI Pill + Write/Ink Switch + Compact Popovers */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHwInitialTab('photo');
                    setHwScannerOpen(true);
                  }}
                  className="glass-button px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer min-w-0"
                  title="Train AI from your handwriting photo or edit pen style"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                    style={{ backgroundColor: hwProfile.inkColor }}
                  />
                  <span className="truncate max-w-[130px] sm:max-w-[190px]">
                    {Object.keys(glyphMap).length > 0 ? hwProfile.profileName : 'Train Handwriting AI'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent)]/16 text-[var(--accent)] shrink-0">
                    {Object.keys(glyphMap).length > 0 ? `${Object.keys(glyphMap).length}g` : 'Upload'}
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  <LiquidGlassSegmented
                    value={sheetViewMode}
                    onChange={(val) => setSheetViewMode(val as 'write' | 'live-ink')}
                    label="Diary Sheet Mode"
                    options={[
                      { value: 'write', label: 'Type & Fonts' },
                      { value: 'live-ink', label: 'My Handwriting Copy' },
                    ]}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setAiToolsOpen((v) => !v);
                      setCustomizeOpen(false);
                      setExportOpen(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                      aiToolsOpen ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-primary)]'
                    }`}
                    title="AI Writing, Cleanup & Translation"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span className={aiToolsOpen ? 'text-white' : ''}>AI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCustomizeOpen((v) => !v);
                      setAiToolsOpen(false);
                      setExportOpen(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                      customizeOpen ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-primary)]'
                    }`}
                    title="Paper, Ink Color & Mood"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Style</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen((v) => !v);
                      setAiToolsOpen(false);
                      setCustomizeOpen(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                      exportOpen ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-primary)]'
                    }`}
                    title="Export PDF, Image or Keepsake Book"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Export</span>
                  </button>
                </div>
              </div>

              {/* Collapsible AI Assist Menu Drawer */}
              {aiToolsOpen && (
                <div className="p-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--surface-elevated)] space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={aiJournalBusy}
                      onClick={() => handleJournalAiAssist('cleanup_preserve_meaning')}
                      className="glass-button px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Wand2 className="w-3 h-3 text-[var(--accent)]" /> AI Cleanup (Keep Original)
                    </button>
                    <button
                      type="button"
                      disabled={aiJournalBusy}
                      onClick={() => handleJournalAiAssist('suggest_title')}
                      className="glass-button px-2.5 py-1 text-[11px]"
                    >
                      Suggest Title
                    </button>
                    <button
                      type="button"
                      disabled={aiJournalBusy}
                      onClick={() => handleJournalAiAssist('summarize')}
                      className="glass-button px-2.5 py-1 text-[11px]"
                    >
                      Summarize
                    </button>
                    <button
                      type="button"
                      disabled={aiJournalBusy}
                      onClick={() =>
                        handleJournalAiAssist(voiceLang === 'gu-IN' ? 'translate_english' : 'translate_gujarati')
                      }
                      className="glass-button px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                    >
                      <Languages className="w-3 h-3" /> {voiceLang === 'gu-IN' ? 'To EN' : 'To ગુજરાતી'}
                    </button>
                    <button
                      type="button"
                      disabled={aiJournalBusy}
                      onClick={() => handleJournalAiAssist('translate_hindi')}
                      className="glass-button px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                    >
                      <Languages className="w-3 h-3" /> To हिन्दी
                    </button>
                  </div>

                  {jOriginalTranscript && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-[var(--glass-border-subtle)]">
                      <button
                        type="button"
                        onClick={() => setCompareVoiceView((v) => !v)}
                        className="text-[var(--accent)] font-semibold hover:underline"
                      >
                        {compareVoiceView ? 'Hide Original vs Edited Transcript' : 'Compare Original Transcript'}
                      </button>
                      {jOriginalTranscript !== jReflection && (
                        <button
                          type="button"
                          onClick={() => handleReflectionChange(jOriginalTranscript)}
                          className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <RotateCcw className="w-3 h-3" /> Restore Original
                        </button>
                      )}
                    </div>
                  )}

                  {compareVoiceView && jOriginalTranscript && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div className="p-2 rounded-xl bg-[var(--surface-card)] border border-[var(--glass-border-subtle)]">
                        <div className="text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">Original Spoken Transcript</div>
                        <p className="text-xs whitespace-pre-line">{jOriginalTranscript}</p>
                      </div>
                      <div className="p-2 rounded-xl bg-[var(--surface-card)] border border-[var(--accent)]/30">
                        <div className="text-[10px] font-bold uppercase text-[var(--accent)] mb-1">Edited / Page Version</div>
                        <p className="text-xs whitespace-pre-line">{jEditedText || jReflection}</p>
                      </div>
                    </div>
                  )}

                  {aiSummaryBox && (
                    <div className="p-2 rounded-xl bg-[var(--accent)]/10 border border-[var(--accent)]/25 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-bold text-[var(--accent)] uppercase">
                        <span>AI Entry Summary</span>
                        <button type="button" onClick={() => setAiSummaryBox('')}>Dismiss</button>
                      </div>
                      <p className="whitespace-pre-line">{aiSummaryBox}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Paper, Ink, & Mood Panel */}
              {customizeOpen && (
                <div className="p-3 sm:p-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--surface-elevated)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Ink:</span>
                      {['#1e3a8a', '#111827', '#065f46', '#7f1d1d'].map((ink) => (
                        <button
                          key={ink}
                          type="button"
                          onClick={() => updateHwProfile({ inkColor: ink })}
                          aria-label={`Set ink ${ink}`}
                          className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                            hwProfile.inkColor === ink ? 'border-[var(--accent)] scale-120' : 'border-slate-300 dark:border-white/70'
                          }`}
                          style={{ backgroundColor: ink }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setHwScannerOpen(true)}
                      className="glass-button-primary px-3 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1 text-white cursor-pointer"
                    >
                      <PenTool className="w-3 h-3" />
                      <span>Open Full Ink Studio</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)]">Notebook Paper</div>
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {(
                        [
                          { k: 'paper-white-ruled', l: 'White Ruled' },
                          { k: 'paper-cream', l: 'Cream Diary' },
                          { k: 'paper-muji', l: 'Minimal Dotted' },
                          { k: 'paper-obsidian', l: 'Night Obsidian' },
                          { k: 'paper-vintage', l: 'Vintage Kraft' },
                          { k: 'paper-plain', l: 'Plain Clean' },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.k}
                          type="button"
                          onClick={() => updateHwProfile({ paperStyle: p.k })}
                          className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                            hwProfile.paperStyle === p.k ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-secondary)]'
                          }`}
                        >
                          {p.l}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)]">Mood Tag</div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { mood: 'Calm', icon: Sparkles, label: 'Calm', color: 'text-sky-500 dark:text-sky-300' },
                        { mood: 'Focused', icon: Target, label: 'Focused', color: 'text-indigo-500 dark:text-indigo-300' },
                        { mood: 'Energized', icon: Zap, label: 'Energized', color: 'text-amber-500 dark:text-amber-300' },
                        { mood: 'Happy', icon: Smile, label: 'Happy', color: 'text-emerald-500 dark:text-emerald-300' },
                        { mood: 'Tired', icon: Moon, label: 'Tired', color: 'text-purple-500 dark:text-purple-300' },
                        { mood: 'Stressed', icon: AlertCircle, label: 'Stressed', color: 'text-rose-500 dark:text-rose-300' },
                      ].map((m) => {
                        const isSelected = jMood === m.mood;
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.mood}
                            type="button"
                            onClick={() => setJMood(m.mood)}
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                              isSelected
                                ? 'glass-button-primary text-white shadow-sm'
                                : 'glass-button text-[var(--text-secondary)]'
                            }`}
                          >
                            <Icon className={`w-3 h-3 ${isSelected ? 'text-white' : m.color}`} />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Collapsible Export, Story 9:16, Seal & Print Panel */}
              {exportOpen && (
                <div className="p-3 sm:p-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--surface-elevated)] space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['a4', 'story', 'polaroid'] as const).map((presetKey) => (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() => setExportPreset(presetKey)}
                          className={`px-2.5 py-1 rounded-xl font-semibold uppercase text-[10.5px] cursor-pointer ${
                            exportPreset === presetKey
                              ? 'glass-button-primary text-white'
                              : 'glass-button text-[var(--text-secondary)]'
                          }`}
                        >
                          {presetKey === 'story' ? 'Story 9:16' : presetKey}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1" title="Page footer stamp seal">
                      {(['crest', 'wax', 'nib', 'none'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setSealStyle(st)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold capitalize cursor-pointer ${
                            sealStyle === st
                              ? 'bg-[var(--accent)]/16 text-[var(--accent)] border border-[var(--accent)]/35'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {st === 'none' ? 'No Seal' : st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={exportHandwrittenPdfNow}
                      className="glass-button-primary px-3.5 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 text-white cursor-pointer disabled:opacity-50"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{exportingPdf ? 'Building PDF...' : 'Download Multi-Page PDF'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingPng}
                      onClick={() => exportHandwrittenPng()}
                      className="glass-button px-3.5 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{exportingPng ? 'Exporting...' : 'Download Sheet PNG'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setKeepsakeOpen(true)}
                      className="glass-button px-3.5 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 text-[var(--text-primary)] cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Print / Keepsake Book</span>
                    </button>
                  </div>

                  {/* Full Handwritten Page Layout & Multi-Page PDF Controls */}
                  <div className="pt-2.5 border-t border-[var(--glass-border-subtle)] grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] text-[var(--text-secondary)] mb-1">PDF Size</label>
                      <GlassSelect
                        value={pageSize}
                        onChange={(v) => setPageSize(v as PageSizeKey)}
                        ariaLabel="Handwritten page size"
                        className="w-full px-2.5 py-1 text-xs"
                        options={[
                          { value: 'a4', label: 'A4' },
                          { value: 'letter', label: 'Letter' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--text-secondary)] mb-1">Orientation</label>
                      <GlassSelect
                        value={pageOrientation}
                        onChange={(v) => setPageOrientation(v as PageOrientation)}
                        ariaLabel="Handwritten page orientation"
                        className="w-full px-2.5 py-1 text-xs"
                        options={[
                          { value: 'portrait', label: 'Portrait' },
                          { value: 'landscape', label: 'Landscape' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--text-secondary)] mb-1">Margins ({pageMarginMm}mm)</label>
                      <input
                        type="range"
                        min={10}
                        max={32}
                        value={pageMarginMm}
                        onChange={(e) => setPageMarginMm(Number(e.target.value))}
                        className="w-full accent-[var(--accent)] mt-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--text-secondary)] mb-1">Ink Font ({pageFontSize}px)</label>
                      <input
                        type="range"
                        min={16}
                        max={34}
                        value={pageFontSize}
                        onChange={(e) => setPageFontSize(Number(e.target.value))}
                        className="w-full accent-[var(--accent)] mt-1.5"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showDateHeader}
                          onChange={(e) => setShowDateHeader(e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        <span>Date Header</span>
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
                    <input
                      type="text"
                      value={pdfCustomName}
                      onChange={(e) => setPdfCustomName(e.target.value)}
                      placeholder={`mydayos-diary-${jDate}.pdf`}
                      className="glass-input px-2.5 py-1 text-[11px] font-mono-num w-48"
                    />
                  </div>
                </div>
              )}

              {/* HERO PAPER SHEET — Front & Center Without Nested Box Clutter */}
              <div className="space-y-2 pt-0.5">
                {voiceStatus && (
                  <div className="text-xs text-[var(--accent)] font-medium px-3 py-2 rounded-xl bg-[var(--accent)]/10">
                    {voiceStatus}
                  </div>
                )}

                {sheetViewMode === 'live-ink' ? (
                  <div className="space-y-2.5">
                    <HandwrittenLiveCanvas
                      text={jReflection}
                      dateLabel={formatDateReadable(jDate, data.settings.dateFormat)}
                      moodLabel={jMood}
                      titleLabel={jTitle.trim() || "Raa's Personal Diary"}
                      paperStyle={hwProfile.paperStyle}
                      preset={exportPreset}
                      profile={{
                        inkColor: hwProfile.inkColor,
                        slantDeg: hwProfile.slantDeg,
                        letterSpacing: hwProfile.letterSpacing,
                        lineScale: hwProfile.lineScale,
                        thumbUrl: hwProfile.thumbUrl,
                      }}
                      glyphMap={glyphMap}
                      sealStyle={sealStyle}
                      authenticity={activeAuthenticity}
                    />
                    <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={authEnabled}
                            onChange={(e) => setAuthEnabled(e.target.checked)}
                            className="accent-[var(--accent)]"
                          />
                          <span>Document Authenticity &amp; Blank Physical Signature (Print Sign-Off)</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleIssueDocumentId()}
                            disabled={issuingDocId}
                            className="px-2.5 py-1 rounded-lg glass-button text-[11px] font-semibold cursor-pointer"
                          >
                            {issuingDocId ? 'Issuing...' : issuedDocRecord ? 'Re-Issue Verified ID' : 'Issue Verified ID'}
                          </button>
                          {issuedDocRecord && issuedDocRecord.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeDocumentId()}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 text-[11px] font-semibold cursor-pointer"
                            >
                              Revoke ID
                            </button>
                          )}
                        </div>
                      </div>
                      {authEnabled && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                          <input
                            type="text"
                            value={authPreparedBy}
                            onChange={(e) => setAuthPreparedBy(e.target.value)}
                            placeholder="Prepared by name (e.g. Raa)"
                            className="glass-input px-2.5 py-1.5"
                          />
                          <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={authShowDisclosure}
                              onChange={(e) => setAuthShowDisclosure(e.target.checked)}
                              className="accent-[var(--accent)]"
                            />
                            <span>Show “Digitally generated in my handwriting style” note</span>
                          </label>
                          <div className="sm:col-span-2 text-[10.5px] text-[var(--text-muted)]">
                            {issuedDocRecord
                              ? `Verified ID: ${issuedDocRecord.docId} • Status: ${issuedDocRecord.status.toUpperCase()} • Signature line stays strictly blank for real pen signing after printing.`
                              : 'Signature line stays strictly blank so you can sign physically with a pen after printing.'}
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleVoiceRecording}
                          className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                            voiceRecording ? 'bg-rose-500 text-white animate-pulse' : 'glass-button-primary text-white'
                          }`}
                        >
                          {voiceRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                          <span>{voiceRecording ? 'Stop Dictation' : 'Speak → Writes in My Ink'}</span>
                        </button>
                        <GlassSelect
                          value={voiceLang}
                          onChange={(val) => setVoiceLang(val as VoiceLangCode)}
                          ariaLabel="Voice dictation language"
                          className="px-2.5 py-1 text-[11px] font-medium rounded-full"
                          options={VOICE_LANGUAGES.map((v) => ({ value: v.code, label: v.shortLabel }))}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setHwInitialTab('photo');
                            setHwScannerOpen(true);
                          }}
                          className="glass-button px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 text-[var(--accent)] cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Scan My Handwriting</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHwInitialTab('draw');
                            setHwScannerOpen(true);
                          }}
                          className="glass-button px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          Edit Letters
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div
                      className={`${hwProfile.paperStyle} relative rounded-2xl border border-black/10 dark:border-white/15 shadow-lg overflow-hidden`}
                      style={{
                        transform: editorZoomPct === 100 ? undefined : `scale(${editorZoomPct / 100})`,
                        transformOrigin: 'top center',
                      }}
                    >
                      {/* Clean Borderless Paper Header: Date, Title, Undo/Redo, Format */}
                      <div className="px-4 pl-10 pt-3 pb-2 border-b border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex-1 min-w-[160px] space-y-0.5">
                          <div className="flex items-center gap-2 text-[10.5px] opacity-65" style={{ color: hwProfile.paperStyle === 'paper-obsidian' ? '#cbd5e1' : '#475569' }}>
                            <span className="font-semibold">{formatDateReadable(jDate, data.settings.dateFormat)}</span>
                            <span>·</span>
                            <span>{jMood}</span>
                          </div>
                          <input
                            value={jTitle}
                            onChange={(e) => setJTitle(applyPhoneticInput(jTitle, e.target.value))}
                            placeholder="Optional Diary Title (English, ગુજરાતી, हिन्दी...)"
                            className="w-full bg-transparent border-0 p-0 text-base font-bold focus:outline-none placeholder:opacity-45"
                            style={{
                              color: hwProfile.paperStyle === 'paper-obsidian' ? '#e0f2fe' : hwProfile.inkColor,
                              fontFamily: activeDiaryFont.family,
                            }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1 shrink-0" style={{ color: hwProfile.paperStyle === 'paper-obsidian' ? '#cbd5e1' : '#334155' }}>
                          {DIARY_FONT_OPTIONS.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setDiaryFontStyle(f.id);
                                try {
                                  localStorage.setItem('raa_diary_font_style', f.id);
                                } catch {
                                  // ignore
                                }
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer transition-colors ${
                                diaryFontStyle === f.id
                                  ? 'bg-[var(--accent)] text-white'
                                  : 'bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15'
                              }`}
                              style={{ fontFamily: f.family }}
                              title={`Use ${f.label} font`}
                            >
                              {f.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={handleUndoReflection}
                            disabled={undoStackRef.current.length === 0}
                            title="Undo edit"
                            aria-label="Undo journal edit"
                            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={handleRedoReflection}
                            disabled={redoStackRef.current.length === 0}
                            title="Redo edit"
                            aria-label="Redo journal edit"
                            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                          >
                            <Redo2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={handleCleanVoiceText}
                            disabled={!jReflection.trim()}
                            title="Clean punctuation & spacing"
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Wand2 className="w-3 h-3" /> Format
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={9}
                        value={jReflection}
                        onChange={(e) => handleReflectionChange(e.target.value, true)}
                        placeholder={t(data.settings.language, 'diaryPlaceholder')}
                        style={{
                          color: hwProfile.paperStyle === 'paper-obsidian' ? '#e0f2fe' : hwProfile.inkColor,
                          fontFamily: activeDiaryFont.family,
                          transform: activeDiaryFont.skewed ? `skewX(${hwProfile.slantDeg}deg)` : undefined,
                          transformOrigin: 'left top',
                          fontSize: `${Math.round(pageFontSize * 0.8)}px`,
                          lineHeight: '28px',
                        }}
                        className="w-full p-4 pl-10 pr-4 bg-transparent border-0 placeholder:opacity-45 focus:outline-none resize-y min-h-[240px]"
                      />

                      <div
                        className="px-4 py-2 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        style={{ color: hwProfile.paperStyle === 'paper-obsidian' ? '#cbd5e1' : '#475569' }}
                      >
                        <span>{jReflection.trim().split(/\s+/).filter(Boolean).length} words · {jReflection.length} chars</span>
                        {jReflection.trim() && (
                          <button
                            type="button"
                            onClick={() => setSheetViewMode('live-ink')}
                            className="font-semibold text-blue-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PenTool className="w-3 h-3" /> Preview in My Handwriting →
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Calm Single Voice & Multilingual Phonetic Control Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleVoiceRecording}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            voiceRecording ? 'bg-rose-500 text-white animate-pulse' : 'glass-button-primary text-white'
                          }`}
                        >
                          {voiceRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                          <span>
                            {voiceRecording
                              ? `${String(Math.floor(voiceSeconds / 60)).padStart(2, '0')}:${String(voiceSeconds % 60).padStart(2, '0')} Stop`
                              : 'Speak'}
                          </span>
                        </button>

                        <GlassSelect
                          value={voiceLang}
                          onChange={(val) => setVoiceLang(val as VoiceLangCode)}
                          ariaLabel="More voice languages"
                          className="px-2.5 py-1 text-[11px] font-medium rounded-full"
                          options={VOICE_LANGUAGES.map((v) => ({ value: v.code, label: v.label }))}
                        />

                        {voiceRecording && (
                          <button
                            type="button"
                            onClick={() => stopRecordingInternal(true)}
                            className="glass-button px-2.5 py-1 text-[11px] text-rose-500"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold text-[var(--text-secondary)]">Typing:</span>
                        {(
                          [
                            ['off', 'ABC'],
                            ['gu', t(data.settings.language, 'phoneticModeGu')],
                            ['hi', 'अ हिन्दी'],
                          ] as const
                        ).map(([modeKey, label]) => (
                          <button
                            key={modeKey}
                            type="button"
                            onClick={() => setPhoneticMode(modeKey)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                              phoneticMode === modeKey
                                ? 'glass-button-primary text-white'
                                : 'glass-button text-[var(--text-secondary)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                        {jReflection.trim() && /[a-zA-Z]/.test(jReflection) && (
                          <button
                            type="button"
                            onClick={() => {
                              handleReflectionChange(transliterateRomanToGujarati(jReflection));
                              setVoiceStatus('Converted Roman text into ગુજરાતી script');
                              window.setTimeout(() => setVoiceStatus(''), 2500);
                            }}
                            className="glass-button px-2.5 py-1 text-[11px] font-medium text-[var(--accent)]"
                          >
                            {t(data.settings.language, 'convertToGu')}
                          </button>
                        )}
                      </div>
                    </div>

                    {localAudioUrl && (
                      <div className="flex items-center gap-2 px-1">
                        <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <audio src={localAudioUrl} controls className="h-7 flex-1" />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Gratitude & Milestones */}
              <div className="pt-1">
                {(jGratitude || jAchievements) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)]">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5 text-amber-500" />
                        <span>Gratitude &amp; Appreciation</span>
                      </label>
                      <input
                        value={jGratitude}
                        onChange={(e) => setJGratitude(applyPhoneticInput(jGratitude, e.target.value))}
                        placeholder="e.g. Good health, શાંતિમય સવાર..."
                        className="glass-input w-full px-3 py-2 text-xs sm:text-sm font-indic"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Wins &amp; Daily Milestones</span>
                      </label>
                      <input
                        value={jAchievements}
                        onChange={(e) => setJAchievements(applyPhoneticInput(jAchievements, e.target.value))}
                        placeholder="e.g. Completed work, 5km run..."
                        className="glass-input w-full px-3 py-2 text-xs sm:text-sm font-indic"
                      />
                    </div>
                  </div>
                ) : (
                  <details className="group">
                    <summary className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer select-none list-none flex items-center gap-1.5 font-medium py-1">
                      <Plus className="w-3.5 h-3.5 text-[var(--accent)] group-open:rotate-45 transition-transform" />
                      <span>Add Gratitude &amp; Daily Wins (Optional)</span>
                    </summary>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2.5">
                      <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1.5">
                        <label className="block text-xs font-semibold text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                          <Heart className="w-3.5 h-3.5 text-amber-500" />
                          <span>Gratitude &amp; Appreciation</span>
                        </label>
                        <input
                          value={jGratitude}
                          onChange={(e) => setJGratitude(applyPhoneticInput(jGratitude, e.target.value))}
                          placeholder="e.g. Good health, શાંતિમય સવાર..."
                          className="glass-input w-full px-3 py-2 text-sm font-indic"
                        />
                      </div>
                      <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1.5">
                        <label className="block text-xs font-semibold text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Wins &amp; Daily Milestones</span>
                        </label>
                        <input
                          value={jAchievements}
                          onChange={(e) => setJAchievements(applyPhoneticInput(jAchievements, e.target.value))}
                          placeholder="e.g. Completed feature roadmap, 5km run..."
                          className="glass-input w-full px-3 py-2 text-sm font-indic"
                        />
                      </div>
                    </div>
                  </details>
                )}
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {jMsg}
                </span>

                <button
                  type="submit"
                  disabled={isSavingJournal}
                  className="glass-button-primary px-6 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer shadow-lg active:scale-95 transition-transform"
                >
                  <BookHeart className="w-4 h-4" />
                  <span>{isSavingJournal ? t(data.settings.language, 'savingDiary') : t(data.settings.language, 'saveDailyDiary')}</span>
                </button>
              </div>
            </form>
            </div>
          ) : (
            /* Sub-tab 2: Time-Stamped Activity Log */
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 sm:gap-5 items-start">
              <div className="xl:col-span-6 space-y-3 sm:space-y-4">
                <form onSubmit={handleQuickAddDiaryLog} className="glass p-3.5 sm:p-5 space-y-3 sm:space-y-3.5 rounded-3xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[var(--accent)]" />
                      <h2 className="text-base font-semibold">
                        Log Timeline Activity
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuickTime(getCurrentHHmm(data.settings.timezone))}
                      className="text-[11px] text-[var(--accent)] hover:underline font-medium"
                    >
                      Set Current Time
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-4">
                      <label htmlFor="diary-time" className="sr-only">Entry Time</label>
                      <input
                        id="diary-time"
                        type="time"
                        value={quickTime}
                        onChange={(e) => setQuickTime(e.target.value)}
                        className="glass-input w-full px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                    <div className="sm:col-span-8">
                      <input
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(applyPhoneticInput(quickTitle, e.target.value))}
                        placeholder="Short title (e.g. બપોરનું જમણ, Study, Walk)"
                        className="glass-input w-full px-3 py-2 text-sm font-indic"
                      />
                    </div>
                  </div>

                  <GlassSelect
                    value={quickCategory}
                    onChange={(val) => setQuickCategory(val as Category)}
                    ariaLabel="Diary log category"
                    className="w-full px-3 py-2 text-sm"
                    options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-semibold text-[var(--text-secondary)]">Typing:</span>
                    {(
                      [
                        ['off', 'ABC'],
                        ['gu', 'અ ગુજરાતી ફોનેટિક'],
                        ['hi', 'अ हिन्दी फोनेटिक'],
                      ] as const
                    ).map(([modeKey, lbl]) => (
                      <button
                        key={modeKey}
                        type="button"
                        onClick={() => setPhoneticMode(modeKey)}
                        className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                          phoneticMode === modeKey
                            ? 'glass-button-primary text-white'
                            : 'glass-button text-[var(--text-secondary)]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                    {quickActivity.trim() && (
                      <button
                        type="button"
                        onClick={() => setQuickActivity(transliterateRomanToGujarati(quickActivity))}
                        className="glass-button px-2 py-0.5 rounded-full text-[var(--accent)] font-medium"
                      >
                        Roman → ગુજરાતી
                      </button>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={quickActivity}
                    onChange={(e) => setQuickActivity(applyPhoneticInput(quickActivity, e.target.value))}
                    placeholder="Write in English or ગુજરાતી (e.g. સવારે 6:30 વાગે ઉઠ્યો, પાણી પીધું)..."
                    className="glass-input w-full p-3 text-sm font-indic"
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="glass-button-primary px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Today&apos;s Timeline</span>
                    </button>
                  </div>
                </form>
              </div>

              <div className="xl:col-span-6 space-y-3 sm:space-y-4">
                <section className="glass p-3.5 sm:p-5 space-y-3 sm:space-y-4 rounded-3xl">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold">
                      Timeline for {formatDateReadable(jDate, data.settings.dateFormat)}
                    </h3>
                    <span className="text-xs font-mono-num text-[var(--text-muted)]">
                      {logsForDate.length} {logsForDate.length === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>

                  {logsForDate.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                      No time-stamped diary entries recorded for this date yet. Add your first moment on the left!
                    </p>
                  ) : (
                    <div className="space-y-3 relative before:absolute before:left-[18px] before:top-3 before:bottom-3 before:w-px before:bg-[var(--glass-border)]">
                      {logsForDate.map((entry) => (
                        <div key={entry.id} className="relative pl-10">
                          <span
                            className="absolute left-3 top-3.5 w-3 h-3 rounded-full bg-[var(--accent)] ring-4 ring-[var(--background)]"
                            aria-hidden="true"
                          />
                          <div className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                                  {formatTimeDisplay(entry.entryTime, data.settings.timeFormat)}
                                </span>
                                {entry.title && (
                                  <span className="text-sm font-semibold">{entry.title}</span>
                                )}
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  · {entry.category}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditLog(entry)}
                                  aria-label={`Edit diary entry ${entry.entryTime}`}
                                  className="glass-button p-1.5"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.del(`/api/diary-logs/${entry.id}`);
                                    await onRefresh();
                                  }}
                                  aria-label={`Delete diary entry ${entry.entryTime}`}
                                  className="glass-button p-1.5 text-[var(--danger)]"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <p className="font-diary text-[17px] leading-relaxed text-[var(--text-primary)] whitespace-pre-line">
                              {entry.activity}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      )
    ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes or tags..."
                className="glass-input w-full pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(['active', 'archived'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNoteArchiveTab(t)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                    noteArchiveTab === t ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-secondary)]'
                  }`}
                >
                  {t} ({data.notes.filter((n) => (t === 'archived' ? Boolean(n.archived) : !n.archived)).length})
                </button>
              ))}
              <button
                type="button"
                onClick={openCreate}
                className="glass-button-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> New Note
              </button>
            </div>
          </div>

          {filteredNotes.length === 0 ? (
            <GlassEmptyState
              icon={<FileText className="w-5 h-5" />}
              title={noteArchiveTab === 'archived' ? 'No archived notes' : 'No matching notes'}
              description="Capture thoughts, study summaries, or personal ideas — convert any note directly into a Task or Diary entry."
              actionLabel={noteArchiveTab === 'active' ? 'Create Note' : undefined}
              onAction={noteArchiveTab === 'active' ? openCreate : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
              {filteredNotes.map((n) => (
                <div key={n.id} className="glass p-3.5 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold">{n.title}</h3>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.put(`/api/notes/${n.id}`, { ...n, pinned: !n.pinned });
                            await onRefresh();
                          }}
                          aria-label={n.pinned ? `Unpin ${n.title}` : `Pin ${n.title}`}
                          className={`glass-button p-1.5 ${n.pinned ? 'text-[var(--accent)]' : ''}`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.put(`/api/notes/${n.id}`, { ...n, archived: !n.archived });
                            await onRefresh();
                          }}
                          aria-label={n.archived ? `Restore ${n.title}` : `Archive ${n.title}`}
                          title={n.archived ? 'Restore note' : 'Archive note'}
                          className="glass-button p-1.5"
                        >
                          {n.archived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(n)}
                          aria-label={`Edit ${n.title}`}
                          className="glass-button p-1.5"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.del(`/api/notes/${n.id}`);
                            await onRefresh();
                          }}
                          aria-label={`Delete ${n.title}`}
                          className="glass-button p-1.5 text-[var(--danger)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line">{n.content}</p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[var(--glass-border-subtle)]">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {n.category}
                      {n.linkedDate ? ` · ${formatDateReadable(n.linkedDate, data.settings.dateFormat)}` : ''}
                      {n.tags.length > 0 ? ` · ${n.tags.join(', ')}` : ''}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.post('/api/tasks', {
                            title: n.title,
                            description: n.content.slice(0, 300),
                            dueDate: n.linkedDate || data.today,
                            category: n.category,
                            priority: 'Medium',
                            status: 'Not Started',
                          });
                          setVoiceStatus(`Converted "${n.title}" to a Task`);
                          window.setTimeout(() => setVoiceStatus(''), 2500);
                          await onRefresh();
                        }}
                        className="glass-button px-2.5 py-1 rounded-lg text-[10.5px] font-medium inline-flex items-center gap-1"
                      >
                        <CheckSquare className="w-3 h-3 text-[var(--success)]" /> To Task
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('Diary');
                          setDiarySubTab('Story');
                          setJTitle(n.title);
                          handleReflectionChange(jReflection ? `${jReflection}\n\n${n.content}` : n.content);
                        }}
                        className="glass-button px-2.5 py-1 rounded-lg text-[10.5px] font-medium inline-flex items-center gap-1"
                      >
                        <BookHeart className="w-3 h-3 text-[var(--accent)]" /> To Diary
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <GlassModal open={modalOpen} onClose={() => { setModalOpen(false); setNoteAssistOutput(null); }} title={editing ? 'Edit Note' : 'New Note'}>
        <form onSubmit={handleSaveNote} className="space-y-3.5">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Note title (ગુજરાતી / हिन्दी / English)" className="glass-input w-full px-3.5 py-2.5 text-sm font-indic" />
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-[var(--text-secondary)]">Script:</span>
            <button
              type="button"
              onClick={() => setPhoneticMode((m) => (m === 'gu' ? 'off' : 'gu'))}
              className={`px-2 py-0.5 rounded-full font-semibold ${
                phoneticMode === 'gu' ? 'glass-button-primary text-white' : 'glass-button'
              }`}
            >
              અ ગુજરાતી ફોનેટિક {phoneticMode === 'gu' ? 'ON' : ''}
            </button>
            <button
              type="button"
              onClick={() => setPhoneticMode((m) => (m === 'hi' ? 'off' : 'hi'))}
              className={`px-2 py-0.5 rounded-full font-semibold ${
                phoneticMode === 'hi' ? 'glass-button-primary text-white' : 'glass-button'
              }`}
            >
              अ हिन्दी {phoneticMode === 'hi' ? 'ON' : ''}
            </button>
            {content.trim() && (
              <button
                type="button"
                onClick={() => setContent(transliterateRomanToGujarati(content))}
                className="glass-button px-2 py-0.5 rounded-full text-[var(--accent)]"
              >
                Roman → ગુજરાતી
              </button>
            )}
          </div>
          <textarea
            rows={5}
            value={content}
            onChange={(e) => {
              const rawVal = e.target.value;
              setContent(
                phoneticMode !== 'off'
                  ? transliterateCompletedWordOnSpace(content, rawVal, phoneticMode)
                  : rawVal
              );
            }}
            placeholder="Write note in English, ગુજરાતી, हिन्दी, or any language..."
            className="glass-input w-full p-3.5 text-sm font-indic"
          />
          {/* AI Note Assist Tools */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">AI Assist:</span>
            <button type="button" disabled={noteAssistBusy} onClick={() => handleNoteAiAssist('summarize')} className="glass-button px-2.5 py-1 text-[11px]">Summarize</button>
            <button type="button" disabled={noteAssistBusy} onClick={() => handleNoteAiAssist('action_items')} className="glass-button px-2.5 py-1 text-[11px]">Extract Tasks</button>
            <button type="button" disabled={noteAssistBusy} onClick={() => handleNoteAiAssist('clean_structure')} className="glass-button px-2.5 py-1 text-[11px]">Organize Headings</button>
            <button type="button" disabled={noteAssistBusy} onClick={() => handleNoteAiAssist('polish_grammar')} className="glass-button px-2.5 py-1 text-[11px]">Clean Grammar</button>
          </div>
          {noteAssistOutput && (
            <div className="p-3 rounded-xl bg-[var(--accent)]/10 border border-[var(--accent)]/25 text-xs space-y-2">
              <div className="whitespace-pre-line">{noteAssistOutput.text}</div>
              {noteAssistOutput.tasks && noteAssistOutput.tasks.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    for (const t of noteAssistOutput.tasks || []) {
                      await api.post('/api/tasks', {
                        title: t,
                        dueDate: linkedDate || data.today,
                        category,
                        priority: 'Medium',
                        status: 'Not Started',
                      });
                    }
                    setNoteAssistOutput(null);
                    await onRefresh();
                  }}
                  className="glass-button-primary px-3 py-1 text-[11px] font-semibold"
                >
                  + Add {noteAssistOutput.tasks.length} Tasks to Schedule
                </button>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <GlassSelect
              value={category}
              onChange={(val) => setCategory(val as Category)}
              ariaLabel="Note category"
              className="w-full px-3 py-2 text-sm"
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <input type="date" value={linkedDate} onChange={(e) => setLinkedDate(e.target.value)} className="glass-input w-full px-3 py-2 text-sm font-mono-num" />
          </div>
          <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="Tags (comma-separated)" className="glass-input w-full px-3.5 py-2 text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="glass-button px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="glass-button-primary px-5 py-2 text-xs font-semibold">Save Note</button>
          </div>
        </form>
      </GlassModal>

      <GlassModal open={logModalOpen} onClose={() => setLogModalOpen(false)} title="Edit Time-Log Entry">
        <form onSubmit={handleSaveEditLog} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Time</label>
              <input type="time" value={logTime} onChange={(e) => setLogTime(e.target.value)} className="glass-input w-full px-3 py-2 text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <GlassSelect
                value={logCategory}
                onChange={(val) => setLogCategory(val as Category)}
                ariaLabel="Time-log category"
                className="w-full px-3 py-2 text-sm"
                options={CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </div>
          </div>
          <input value={logTitle} onChange={(e) => setLogTitle(e.target.value)} placeholder="Short title" className="glass-input w-full px-3.5 py-2.5 text-sm" />
          <textarea rows={4} value={logActivity} onChange={(e) => setLogActivity(e.target.value)} placeholder="What did you do at this time?" className="glass-input w-full p-3.5 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLogModalOpen(false)} className="glass-button px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="glass-button-primary px-5 py-2 text-xs font-semibold">Update Entry</button>
          </div>
        </form>
      </GlassModal>

      {/* Keepsake Printable Diary Book Modal */}
      <KeepsakeBookModal
        open={keepsakeOpen}
        onClose={() => setKeepsakeOpen(false)}
        data={data}
        onRefresh={onRefresh}
      />

      {/* Privacy Lock Security Modal */}
      <PrivacyLockModal
        open={lockModalOpen}
        onClose={() => setLockModalOpen(false)}
        onUnlockSuccess={handleUnlockSuccess}
        currentPin={savedPin}
        onSaveNewPin={(newPin) => {
          setSavedPin(newPin);
          localStorage.setItem('raas_diary_pin', newPin);
        }}
      />

      {/* Handwriting Ink Studio: Upload Handwriting Photo, 4x4 Grid Slicer, Draw Letters & Signature */}
      <OwnHandwritingStudioModal
        open={hwScannerOpen}
        onClose={() => setHwScannerOpen(false)}
        initialTab={hwInitialTab}
        profiles={data.handwritingProfiles}
        activeProfileId={activeProfileId}
        onSelectProfile={handleSelectSqlProfile}
        onProfilesRefresh={onRefresh}
        profile={{
          profileName: hwProfile.profileName,
          inkColor: hwProfile.inkColor,
          slantDeg: hwProfile.slantDeg,
          letterSpacing: hwProfile.letterSpacing,
          lineScale: hwProfile.lineScale,
          thumbUrl: hwProfile.thumbUrl,
        }}
        onUpdateProfile={(patch) => updateHwProfile(patch)}
        glyphMap={glyphMap}
        onGlyphMapChanged={(nextMap) => setGlyphMap(nextMap)}
        onNotify={(msg) => {
          setVoiceStatus(msg);
          window.setTimeout(() => setVoiceStatus(''), 2600);
        }}
      />
    </div>
  );
};
