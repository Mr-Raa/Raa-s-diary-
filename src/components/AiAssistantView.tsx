import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Brain,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Droplets,
  History,
  Image as ImageIcon,
  Lock,
  Mic,
  MicOff,
  Paperclip,
  PhoneCall,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BootstrapData } from '../api/client';
import { api } from '../api/client';
import type { AiMessage, AiProposedAction, NavModule } from '../types';
import {
  LiquidGlassSwitch,
  LiquidGlassToastStack,
  type LiquidToastItem,
} from './LiquidGlass';
import { GlassSelect } from './GlassSelect';
import { AuraaIrisGlyph } from './brand/AuraaIrisGlyph';
import { getDefaultVoiceLang, t, VOICE_LANGUAGES, type VoiceLangCode } from '../utils/i18n';
import {
  type IndicPhoneticTarget,
  transliterateCompletedWordOnSpace,
  transliterateRomanToGujarati,
} from '../utils/indicTransliteration';

interface AiAssistantViewProps {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onNavigate?: (m: NavModule) => void;
}

type VoiceLang = VoiceLangCode;

interface PowerMode {
  id: string;
  label: string;
  subtitle: string;
  prompt: string;
  icon: React.ComponentType<{ className?: string }>;
}

const AI_POWER_MODES: PowerMode[] = [
  {
    id: 'plan',
    label: "Auto-Plan Today's Schedule",
    subtitle: 'Schedule tasks & free slots',
    prompt:
      'Analyze my pending tasks, overdue items, routines, and alarms right now, then build a balanced hour-by-hour plan for the rest of today with one-click actions.',
    icon: CalendarClock,
  },
  {
    id: 'diary',
    label: 'Evening Diary & Review',
    subtitle: 'Summarize today & reflection',
    prompt:
      'Review what I completed today, my diary logs, habits, and water intake, give an honest summary, and propose diary log / reflection actions if helpful.',
    icon: BookOpen,
  },
  {
    id: 'hydration',
    label: 'Habit & Water Coach',
    subtitle: 'Check hydration & streaks',
    prompt:
      'Check my water intake, active alarms, and habit streaks today. Recommend practical hydration or wake-up alarms I can activate with one click.',
    icon: Droplets,
  },
  {
    id: 'focus',
    label: 'Deep Focus & Priorities',
    subtitle: 'High-impact task breakdown',
    prompt:
      'Analyze my urgent tasks, priorities, and schedule today. Build a sharp, focused plan for high-leverage execution with zero distractions.',
    icon: Sparkles,
  },
];

const SAFE_AUTO_VOICE_ACTIONS = new Set([
  'create_task',
  'create_alarm',
  'log_diary',
  'log_water',
  'navigate_module',
]);

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*.*?\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-primary)]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded-md bg-white/[0.08] dark:bg-white/[0.05] font-mono-num text-[0.9em] border border-white/10"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function renderFormattedAiText(content: string): React.ReactNode {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listBuffer.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="space-y-1.5 pl-4 list-disc marker:text-[var(--accent)]">
        {listBuffer.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineSegments(item)}
          </li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`b-${idx}`);
      return;
    }
    if (/^#{1,3}\s+/.test(line)) {
      flushList(`h-${idx}`);
      const heading = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <div
          key={`h-${idx}`}
          className="text-sm font-semibold text-[var(--text-primary)] pt-2 first:pt-0"
        >
          {renderInlineSegments(heading)}
        </div>
      );
      return;
    }
    if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      listBuffer.push(line.replace(/^([-*•]|\d+\.)\s+/, ''));
      return;
    }
    flushList(`p-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInlineSegments(line)}
      </p>
    );
  });
  flushList('end');
  return <div className="space-y-2">{blocks}</div>;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/[#*`_~>-]+/g, ' ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({ data, onRefresh, onNavigate }) => {
  const [activeConvId, setActiveConvId] = useState<string | null>(
    data.aiConversations[0]?.id ?? null
  );
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [selectedModel, setSelectedModel] = useState<
    'gemini-4-hydrogen' | 'gemini-4-carbon' | 'gemini-3.1-flash-lite' | 'gemini-4-argon'
  >(data.settings.aiModel || 'gemini-4-hydrogen');
  const [highThinking, setHighThinking] = useState(false);

  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  const [sending, setSending] = useState(false);
  const [applyingKey, setApplyingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);

  // Voice & Mitra Conversational Mode
  const [listening, setListening] = useState(false);
  const [voiceFriendMode, setVoiceFriendMode] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>(() =>
    getDefaultVoiceLang(data.settings.language)
  );
  const [phoneticMode, setPhoneticMode] = useState<'off' | IndicPhoneticTarget>('off');

  useEffect(() => {
    setVoiceLang(getDefaultVoiceLang(data.settings.language));
  }, [data.settings.language]);
  const [voiceNote, setVoiceNote] = useState('');
  const [toasts, setToasts] = useState<LiquidToastItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryCategory, setMemoryCategory] = useState('Preference');
  const [savingMemory, setSavingMemory] = useState(false);

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memoryDraft.trim() || savingMemory) return;
    setSavingMemory(true);
    try {
      await api.post('/api/ai/memories', {
        content: memoryDraft.trim(),
        category: memoryCategory,
      });
      setMemoryDraft('');
      await onRefresh();
      pushToast('Saved to Mark-LIV Memory', 'check');
    } finally {
      setSavingMemory(false);
    }
  };

  const handleToggleJournalPrivacy = async () => {
    const next = !Boolean(data.settings.aiShareJournalConsent);
    await api.put('/api/settings', { aiShareJournalConsent: next });
    await onRefresh();
    pushToast(
      next
        ? 'AURAA can now read journal reflections to personalize suggestions'
        : 'Private journal entries hidden from AI prompts',
      'info'
    );
  };

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const voiceFriendRef = useRef(voiceFriendMode);
  voiceFriendRef.current = voiceFriendMode;

  useEffect(() => {
    if (messages.length > 0) return;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    const render = () => {
      t += 0.06;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0a84ff';
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        ctx.strokeStyle = k === 0 ? accent : 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = k === 0 ? 2.4 : 1.3;
        for (let x = 0; x <= canvas.width; x += 4) {
          const env = Math.sin((x / canvas.width) * Math.PI);
          const y = canvas.height / 2 + Math.sin(x * 0.05 + t + k * 1.4) * 14 * env;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [messages.length]);

  const pushToast = (message: string, icon: LiquidToastItem['icon'] = 'check') => {
    const id = String(Date.now() + Math.random());
    setToasts((prev) => [...prev.slice(-2), { id, message, icon }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  };

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    api
      .get<AiMessage[]>(`/api/ai/conversations/${activeConvId}/messages`)
      .then(setMessages)
      .catch(() => setMessages([]));
  }, [activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
        window.speechSynthesis?.cancel?.();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const speakText = (rawText: string, restartListeningAfter = false) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const spoken = cleanTextForSpeech(rawText);
    if (!spoken) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.lang = voiceLang;
      utterance.rate = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const langPrefix = voiceLang.split('-')[0];
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === voiceLang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => {
        setSpeaking(false);
        if (restartListeningAfter && voiceFriendRef.current) {
          setTimeout(() => startVoiceRecognition(true), 300);
        }
      };
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  };

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const [header, b64] = result.split(',');
      const mime = header.match(/data:(.*?);base64/)?.[1] || file.type || 'image/png';
      setImageBase64(b64);
      setImageMimeType(mime);
      setImagePreviewUrl(result);
      setSelectedModel('gemini-4-argon');
    };
    reader.readAsDataURL(file);
  };

  const applySingleAction = async (
    msg: AiMessage,
    action: AiProposedAction,
    actionIndex: number
  ) => {
    const key = `${msg.id}:${actionIndex}`;
    setApplyingKey(key);
    try {
      const res = await api.post<{
        ok: boolean;
        navigateTo?: NavModule;
        createdType?: string;
        createdId?: string;
      }>('/api/ai/apply-action', {
        action,
        messageId: msg.id,
        actionIndex,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                proposedActions: m.proposedActions?.map((a, idx) =>
                  idx === actionIndex
                    ? {
                        ...a,
                        applied: true,
                        payload:
                          res.createdType && res.createdId
                            ? { ...a.payload, createdType: res.createdType, createdId: res.createdId }
                            : a.payload,
                      }
                    : a
                ),
              }
            : m
        )
      );
      if (action.type === 'navigate_module' || res.navigateTo) {
        const target = (res.navigateTo || action.payload.module) as NavModule | undefined;
        if (target && onNavigate) {
          pushToast(`Opening ${target}...`, 'info');
          setTimeout(() => onNavigate(target), 350);
          return;
        }
      }
      await onRefresh();
      pushToast(`Saved: ${action.label}`, 'check');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not apply action.');
    } finally {
      setApplyingKey(null);
    }
  };

  const handleUndoAction = async (
    msg: AiMessage,
    action: AiProposedAction,
    actionIndex: number
  ) => {
    const createdType = action.payload?.createdType as string | undefined;
    const createdId = action.payload?.createdId as string | undefined;
    if (!createdType || !createdId) return;
    setApplyingKey(`${msg.id}:${actionIndex}`);
    try {
      await api.post('/api/ai/undo-action', {
        createdType,
        createdId,
        messageId: msg.id,
        actionIndex,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                proposedActions: m.proposedActions?.map((a, idx) =>
                  idx === actionIndex ? { ...a, applied: false } : a
                ),
              }
            : m
        )
      );
      await onRefresh();
      pushToast(`Reverted: ${action.label}`, 'info');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not undo action.');
    } finally {
      setApplyingKey(null);
    }
  };

  const handleSend = async (promptOverride?: string, fromVoice = false) => {
    const text = (promptOverride ?? input).trim();
    if (!text && !imageBase64) return;
    setSending(true);
    setErrorMsg('');

    const optimisticUser: AiMessage = {
      id: `temp_${Date.now()}`,
      conversationId: activeConvId || 'pending',
      role: 'user',
      content: text || '[Image uploaded for timetable & note analysis]',
      imageAttached: Boolean(imageBase64),
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    if (!promptOverride) setInput('');

    const imgData = imageBase64;
    const imgMime = imageMimeType;
    setImageBase64(null);
    setImageMimeType(null);
    setImagePreviewUrl(null);

    try {
      const res = await api.post<{
        conversationId: string;
        assistantMessage: AiMessage;
      }>('/api/ai/chat', {
        conversationId: activeConvId,
        message: text,
        requestedModel: selectedModel,
        highThinking: highThinking || selectedModel === 'gemini-4-carbon',
        voiceMode: fromVoice || voiceFriendMode,
        imageBase64: imgData,
        imageMimeType: imgMime,
      });

      if (!activeConvId) {
        setActiveConvId(res.conversationId);
        await onRefresh();
      }
      const assistantMsg = res?.assistantMessage;
      if (assistantMsg) {
        setMessages((prev) => [...prev, assistantMsg]);

        // Auto-execute safe actions when initiated from Voice / Mitra Voice Mode
        if ((fromVoice || voiceFriendRef.current) && assistantMsg.proposedActions?.length) {
          for (let i = 0; i < assistantMsg.proposedActions.length; i++) {
            const act = assistantMsg.proposedActions[i];
            if (act && !act.applied && SAFE_AUTO_VOICE_ACTIONS.has(act.type)) {
              await applySingleAction(assistantMsg, act, i);
            }
          }
        }

        if (fromVoice || autoSpeak || voiceFriendRef.current) {
          speakText(assistantMsg.content || '', voiceFriendRef.current);
        }
      } else {
        setErrorMsg('No response received from AI assistant.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect to AI assistant.');
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecognition = (autoSubmit = false) => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Voice input is not supported in this browser.');
      return;
    }

    try {
      window.speechSynthesis?.cancel?.();
      setSpeaking(false);
    } catch {
      // ignore
    }

    setVoiceNote('');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SpeechRec as any)();
    recognitionRef.current = rec;
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);

    rec.onresult = (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      const spoken = (e.results[0]?.[0]?.transcript || '').trim();
      setListening(false);
      if (!spoken) return;
      if (autoSubmit || voiceFriendRef.current) {
        handleSend(spoken, true);
      } else {
        setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceNote('Microphone access denied or unavailable.');
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleVoiceToggle = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    startVoiceRecognition(voiceFriendMode);
  };

  const toggleVoiceFriendMode = () => {
    const next = !voiceFriendMode;
    setVoiceFriendMode(next);
    setAutoSpeak(next);
    if (next) {
      pushToast('Mitra Voice Mode Active — Listening now...', 'info');
      startVoiceRecognition(true);
    } else {
      try {
        recognitionRef.current?.stop?.();
        window.speechSynthesis?.cancel?.();
      } catch {
        // ignore
      }
      setListening(false);
      setSpeaking(false);
    }
  };

  const handleApplyAll = async (msg: AiMessage) => {
    if (!msg.proposedActions?.length) return;
    setApplyingKey(`${msg.id}:all`);
    try {
      const updates = new Map<number, { createdType?: string; createdId?: string }>();
      for (let i = 0; i < msg.proposedActions.length; i++) {
        const act = msg.proposedActions[i];
        if (act.applied) continue;
        const res = await api.post<{ createdType?: string; createdId?: string }>('/api/ai/apply-action', {
          action: act,
          messageId: msg.id,
          actionIndex: i,
        });
        updates.set(i, res);
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                proposedActions: m.proposedActions?.map((a, idx) => {
                  const res = updates.get(idx);
                  return {
                    ...a,
                    applied: true,
                    payload:
                      res?.createdType && res?.createdId
                        ? { ...a.payload, createdType: res.createdType, createdId: res.createdId }
                        : a.payload,
                  };
                }),
              }
            : m
        )
      );
      await onRefresh();
      pushToast('All proposed actions saved', 'check');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not apply all actions.');
    } finally {
      setApplyingKey(null);
    }
  };

  const handleNewConversation = () => {
    setActiveConvId(null);
    setMessages([]);
    setMobileHistoryOpen(false);
  };

  const modelLabels: Record<string, string> = {
    'gemini-4-hydrogen': 'AURAA 4.0 · Balanced',
    'gemini-4-carbon': 'AURAA Pro · High Thinking',
    'gemini-3.1-flash-lite': 'AURAA Flash · Ultra Fast',
    'gemini-4-argon': 'AURAA Vision · Timetables & Docs',
  };

  const modelShortLabels: Record<string, string> = {
    'gemini-4-hydrogen': 'AURAA 4.0',
    'gemini-4-carbon': 'AURAA Pro',
    'gemini-3.1-flash-lite': 'AURAA Flash',
    'gemini-4-argon': 'AURAA Vision',
  };

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-12 gap-3 lg:gap-5 h-[calc(100dvh-130px)] lg:h-[calc(100vh-140px)] min-h-[460px] w-full relative">
      {/* Desktop Conversation Sidebar (ChatGPT/Claude Style) */}
      <aside className="hidden lg:flex lg:col-span-3 glass p-4 flex-col justify-between gap-3 overflow-hidden rounded-3xl border border-[var(--glass-border)] shadow-xl">
        <div className="space-y-3 overflow-y-auto no-scrollbar">
          <button
            type="button"
            onClick={handleNewConversation}
            className="liquid-glass-pill w-full py-2.5 px-3.5 text-xs font-semibold flex items-center justify-between text-[var(--text-primary)] hover:text-[var(--accent)] transition-all group cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-[var(--accent)]/20 border border-[var(--accent)]/40 flex items-center justify-center text-[var(--accent)] group-hover:scale-110 transition-transform">
                <Plus className="w-3.5 h-3.5" />
              </div>
              <span>New Chat</span>
            </div>
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] opacity-70 group-hover:opacity-100" />
          </button>

          <div className="pt-2">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Recent Chats
            </div>
            {data.aiConversations.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)] italic">
                No previous conversations yet
              </div>
            ) : (
              <div className="space-y-1">
                {data.aiConversations.map((c) => (
                  <div
                    key={c.id}
                    className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-2xl text-xs cursor-pointer transition-all ${
                      activeConvId === c.id
                        ? 'bg-[var(--accent)]/14 border border-[var(--accent)]/30 text-[var(--text-primary)] font-semibold shadow-sm'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveConvId(c.id)}
                      className="truncate text-left flex-1"
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await api.del(`/api/ai/conversations/${c.id}`);
                        if (activeConvId === c.id) {
                          setActiveConvId(null);
                          setMessages([]);
                        }
                        await onRefresh();
                      }}
                      aria-label={`Delete conversation ${c.title}`}
                      className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--danger)] transition-opacity p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--glass-border-subtle)] space-y-2">
          <button
            type="button"
            onClick={() => setMemoryOpen(true)}
            className="w-full glass-button px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-[var(--text-primary)] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Brain className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Mark-LIV Memory</span>
            </span>
            <span className="font-mono-num text-[11px] text-[var(--accent)]">
              {data.aiMemories.length}
            </span>
          </button>
          <div className="text-[11px] text-[var(--text-muted)] leading-relaxed flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="truncate">Tasks, alarms &amp; memory synced</span>
          </div>
        </div>
      </aside>

      {/* Main Chat Workspace */}
      <section className="lg:col-span-9 glass flex flex-col overflow-hidden flex-1 h-full rounded-2xl sm:rounded-3xl border border-[var(--glass-border)] shadow-2xl relative">
        {/* Top Minimalist Bar (ChatGPT / Gemini Header) */}
        <div className="px-2.5 py-2 sm:px-5 sm:py-3 border-b border-[var(--glass-border-subtle)] flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 backdrop-blur-xl bg-[var(--surface-elevated)]">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            {/* Mobile History Sheet Button */}
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              aria-label="Open conversation history"
              className="lg:hidden w-8 h-8 rounded-full glass-button flex items-center justify-center shrink-0 text-[var(--text-primary)] cursor-pointer"
            >
              <History className="w-4 h-4" />
            </button>

            {/* Model Selector Capsule Dropdown */}
            <div className="relative min-w-0 max-w-full">
              <button
                type="button"
                onClick={() => setModelDropdownOpen((v) => !v)}
                className="liquid-glass-pill max-w-full min-w-0 px-2.5 sm:px-3 py-1.5 flex items-center gap-1.5 sm:gap-2 text-xs font-semibold text-[var(--text-primary)] transition-all cursor-pointer"
              >
                <div className="w-2 h-2 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] shrink-0" />
                <span className="truncate sm:hidden">
                  {modelShortLabels[selectedModel] || 'AURAA 4.0'}
                </span>
                <span className="hidden sm:inline truncate max-w-[220px]">
                  {modelLabels[selectedModel] || 'AURAA 4.0'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
              </button>

              {modelDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setModelDropdownOpen(false)}
                  />
                  <div className="absolute left-0 mt-1.5 w-64 rounded-2xl glass-modal p-1.5 z-40 border border-[var(--glass-border)] shadow-2xl space-y-1">
                    {[
                      { id: 'gemini-4-hydrogen', name: 'AURAA 4.0', desc: 'Balanced & Daily Assistant' },
                      { id: 'gemini-4-carbon', name: 'AURAA Pro', desc: 'High Thinking & Deep Reasoning' },
                      { id: 'gemini-3.1-flash-lite', name: 'AURAA Flash', desc: 'Ultra Fast brief generation' },
                      { id: 'gemini-4-argon', name: 'AURAA Vision', desc: 'Analyzes photos & timetables' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedModel(m.id as typeof selectedModel);
                          setModelDropdownOpen(false);
                        }}
                        className={`w-full text-left p-2 rounded-xl text-xs transition-colors flex flex-col cursor-pointer ${
                          selectedModel === m.id
                            ? 'bg-[var(--accent)]/14 text-[var(--accent)] font-semibold'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="font-semibold">{m.name}</span>
                        <span className="text-[10.5px] opacity-70">{m.desc}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Header Actions: Compact Clean Chat Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Multilingual Voice Selector */}
            <GlassSelect
              value={voiceLang}
              onChange={(val) => setVoiceLang(val as VoiceLang)}
              ariaLabel="Voice language"
              className="px-2 py-1 text-[11px] font-medium h-7 sm:h-8 rounded-full !gap-1 shrink-0"
              options={VOICE_LANGUAGES.map((v) => ({ value: v.code, label: v.shortLabel }))}
            />

            {/* Voice Live / Mitra Mode */}
            <button
              type="button"
              onClick={toggleVoiceFriendMode}
              aria-label="Toggle Voice Conversation"
              title="Voice Call Mode"
              className={`h-7 sm:h-8 px-2 sm:px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                voiceFriendMode
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                  : 'glass-button text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{voiceFriendMode ? 'Voice Live' : 'Voice Mode'}</span>
            </button>

            {/* Audio Read-out Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = !autoSpeak;
                setAutoSpeak(next);
                if (!next) {
                  try {
                    window.speechSynthesis?.cancel?.();
                    setSpeaking(false);
                  } catch {
                    // ignore
                  }
                }
              }}
              aria-label={autoSpeak ? 'Mute voice replies' : 'Read replies aloud'}
              title={autoSpeak ? 'Mute voice' : 'Enable voice read-out'}
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                autoSpeak
                  ? 'bg-[var(--accent)]/18 text-[var(--accent)] border border-[var(--accent)]/40'
                  : 'glass-button text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {/* Mark-LIV Memory Drawer Button */}
            <button
              type="button"
              onClick={() => setMemoryOpen(true)}
              aria-label="Open persistent AI memory"
              title="Mark-LIV Persistent Memory"
              className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-full glass-button text-[11px] font-semibold flex items-center gap-1 text-[var(--text-primary)] cursor-pointer"
            >
              <Brain className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span className="hidden md:inline">Memory</span>
              <span className="font-mono-num text-[var(--accent)]">{data.aiMemories.length}</span>
            </button>

            {/* New Chat Button */}
            <button
              type="button"
              onClick={handleNewConversation}
              aria-label="Start new chat"
              title="New Chat"
              className="h-7 w-7 sm:h-8 sm:w-auto sm:px-3 rounded-full glass-button text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--text-primary)] transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden md:inline">New Chat</span>
            </button>
          </div>
        </div>

        {/* Explicit Privacy Disclosure & Consent Banner for Private Journal */}
        <div className="px-3 sm:px-5 py-1.5 border-b border-[var(--glass-border-subtle)] bg-[var(--surface-card)]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            {data.settings.aiShareJournalConsent ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span>
              {data.settings.aiShareJournalConsent
                ? 'Private journal & voice reflections shared with AURAA prompts.'
                : 'Privacy Lock: Private diary reflections hidden from AI (only schedule & task stats shared).'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleJournalPrivacy}
            className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer inline-flex items-center gap-1"
          >
            {data.settings.aiShareJournalConsent ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>{data.settings.aiShareJournalConsent ? 'Hide Diary from AI' : 'Allow Diary Context'}</span>
          </button>
        </div>

        {/* Mark-LIV Persistent AI Memory Drawer Overlay */}
        {memoryOpen && (
          <div className="absolute inset-0 z-50 bg-black/55 backdrop-blur-md flex justify-end">
            <div className="glass-modal w-full sm:w-96 h-full border-l border-[var(--glass-border)] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xl">
              <div className="space-y-3 overflow-y-auto no-scrollbar">
                <div className="flex items-center justify-between pb-2 border-b border-[var(--glass-border-subtle)]">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-[var(--accent)]" />
                    <div>
                      <div className="text-sm font-bold">Mark-LIV Persistent Memory</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">Facts saved in SQLite across all chats</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMemoryOpen(false)}
                    aria-label="Close memory drawer"
                    className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleAddMemory} className="space-y-2">
                  <div className="flex gap-1.5">
                    {(['Preference', 'Goal', 'Routine', 'Personal'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setMemoryCategory(cat)}
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                          memoryCategory === cat ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-secondary)]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={memoryDraft}
                    onChange={(e) => setMemoryDraft(e.target.value)}
                    placeholder="e.g. Prefer deep study blocks between 7–9 AM, reply in concise Hinglish/Gujarati."
                    className="glass-input w-full p-2.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!memoryDraft.trim() || savingMemory}
                    className="glass-button-primary w-full py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    {savingMemory ? 'Saving...' : 'Save Persistent Memory'}
                  </button>
                </form>

                <div className="space-y-2 pt-2">
                  {data.aiMemories.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] text-center py-4">
                      No persistent facts stored yet. Add goals or preferences above.
                    </p>
                  ) : (
                    data.aiMemories.map((mem) => (
                      <div
                        key={mem.id}
                        className="p-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <span className="text-[10px] font-bold uppercase text-[var(--accent)]">
                            {mem.category}
                          </span>
                          <p className="text-[var(--text-primary)] leading-relaxed">{mem.content}</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.del(`/api/ai/memories/${mem.id}`);
                            await onRefresh();
                          }}
                          aria-label="Delete memory"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMemoryOpen(false)}
                className="glass-button w-full py-2 text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Mobile History Drawer / Slide-Over Sheet */}
        {mobileHistoryOpen && (
          <div className="lg:hidden absolute inset-0 z-50 bg-black/55 backdrop-blur-md flex flex-col justify-end sm:justify-start">
            <div className="glass-modal border-t sm:border-r p-4 h-[75vh] sm:h-full sm:w-80 rounded-t-3xl sm:rounded-none flex flex-col justify-between shadow-2xl">
              <div className="space-y-3 overflow-y-auto no-scrollbar">
                <div className="flex items-center justify-between pb-2 border-b border-[var(--glass-border-subtle)]">
                  <span className="text-sm font-bold flex items-center gap-2">
                    <History className="w-4 h-4 text-[var(--accent)]" />
                    <span>Conversation History</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileHistoryOpen(false)}
                    className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                    aria-label="Close history"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleNewConversation}
                  className="liquid-glass-pill w-full py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 text-[var(--text-primary)]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Start New Chat</span>
                </button>

                <div className="space-y-1 pt-2">
                  {data.aiConversations.map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs ${
                        activeConvId === c.id
                          ? 'bg-[var(--surface-elevated)] font-semibold text-[var(--text-primary)] border border-[var(--glass-border)]'
                          : 'text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConvId(c.id);
                          setMobileHistoryOpen(false);
                        }}
                        className="truncate text-left flex-1"
                      >
                        {c.title}
                      </button>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await api.del(`/api/ai/conversations/${c.id}`);
                          if (activeConvId === c.id) {
                            setActiveConvId(null);
                            setMessages([]);
                          }
                          await onRefresh();
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Message Stream Area */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-3 sm:p-6 space-y-4 sm:space-y-6">
          {messages.length === 0 ? (
            /* Pure Distraction-Free Chat Welcome (Extra helper suggestions opt-in only) */
            <div className="min-h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-8 sm:py-12 space-y-4">
              <canvas ref={waveCanvasRef} width={220} height={48} className="opacity-90" />

              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] font-display">
                Ask AURAA, {data.user.name}.
              </h2>

              <button
                type="button"
                onClick={() => setShowSuggestions((v) => !v)}
                className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                {showSuggestions ? 'Hide Quick Ideas' : 'Show Quick Ideas ▾'}
              </button>

              {showSuggestions && (
                <div className="flex flex-wrap items-center justify-center gap-2 max-w-md pt-1">
                  {[
                    { label: '+ Add Task', prompt: 'Create a task for me: ' },
                    { label: '+ Set Alarm', prompt: 'Set an alarm for ' },
                    { label: '+ Write Diary', prompt: 'Log an entry in my diary today: ' },
                    { label: '+ Water 250ml', prompt: 'Log 250ml water intake' },
                    { label: 'Plan Today', prompt: 'Plan my schedule for the rest of today with my tasks and alarms' },
                    { label: 'Read Handwriting Photo', prompt: 'Read my attached handwritten page photo cleanly and extract notes & tasks:' },
                  ].map((item, i) => (
                    <button
                      key={i}
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        setInput(item.prompt);
                        textareaRef.current?.focus();
                      }}
                      className="glass-button px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all active:scale-95 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('notes')}
                      className="glass-button-primary px-3.5 py-1.5 rounded-full text-xs font-semibold text-white transition-all active:scale-95 cursor-pointer"
                    >
                      Upload My Handwriting →
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Pure Chat Message Stream */
            messages.filter(Boolean).map((m) => {
              const pendingActionsCount = (m?.proposedActions || []).filter((a) => a && !a.applied).length;
              return (
                <div
                  key={m.id || Math.random()}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} space-y-1.5`}
                >
                  {m.role === 'user' ? (
                    <div className="max-w-[88%] sm:max-w-[75%] rounded-3xl rounded-br-sm px-4 py-3 glass-button-primary text-white shadow-lg text-sm">
                      <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                    </div>
                  ) : (
                    <div className="w-full max-w-[96%] sm:max-w-[88%] flex items-start gap-2.5 sm:gap-3.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/35 flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--accent)]" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="rounded-3xl rounded-tl-sm p-4 sm:p-5 glass border border-[var(--glass-border-subtle)] text-sm space-y-3 text-[var(--text-primary)]">
                          {renderFormattedAiText(m.content)}

                          <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[var(--glass-border-subtle)] text-[11px] text-[var(--text-muted)]">
                            <span className="truncate opacity-80">
                              {m.model || 'AURAA'}
                              {m.thinkingUsed ? ' · Deep Think' : ''}
                            </span>
                            <div className="flex items-center gap-3 shrink-0">
                              <button
                                type="button"
                                onClick={() => speakText(m.content, false)}
                                className="flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors"
                                aria-label="Listen to message"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Listen</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(m.content);
                                  setCopiedId(m.id);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                className="flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors"
                              >
                                {copiedId === m.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Proposed Actions + Working 1-Tap Undo */}
                        {m.proposedActions && m.proposedActions.length > 0 && (
                          <div className="mt-2 space-y-2 max-w-xl">
                            {pendingActionsCount > 1 && (
                              <div className="flex justify-end pb-1">
                                <button
                                  type="button"
                                  disabled={applyingKey === `${m.id}:all`}
                                  onClick={() => handleApplyAll(m)}
                                  className="glass-button-primary px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-md active:scale-95 transition-all disabled:opacity-60"
                                >
                                  <CheckCheck className="w-3.5 h-3.5" />
                                  <span>
                                    {applyingKey === `${m.id}:all`
                                      ? 'Saving All...'
                                      : `Apply All (${pendingActionsCount})`}
                                  </span>
                                </button>
                              </div>
                            )}

                            {m.proposedActions.map((act, idx) => {
                              const isBusy = applyingKey === `${m.id}:${idx}`;
                              const canUndo = Boolean(act.applied && act.payload?.createdType && act.payload?.createdId);
                              return (
                                <div
                                  key={idx}
                                  className="p-3 rounded-2xl border border-[var(--glass-border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-between gap-3 shadow-sm"
                                >
                                  <div className="text-xs min-w-0">
                                    <div className="font-semibold text-[var(--text-primary)] truncate">
                                      {act.label}
                                    </div>
                                    <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                                      {act.type.replace('_', ' ')} · 1-click action
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {canUndo && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleUndoAction(m, act, idx)}
                                        className="px-2.5 py-1.5 rounded-full text-[11px] font-semibold border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 flex items-center gap-1 cursor-pointer"
                                        title="Undo this action"
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                        <span>Undo</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={Boolean(act.applied) || isBusy}
                                      onClick={() => applySingleAction(m, act, idx)}
                                      className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all ${
                                        act.applied
                                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                                          : 'liquid-glass-pill text-[var(--text-primary)] cursor-pointer'
                                      }`}
                                    >
                                      {act.applied ? 'Saved ✓' : isBusy ? 'Saving...' : 'Confirm'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 pl-2">
              <div className="neon-thinking-pill px-4 py-1.5 rounded-full text-xs font-semibold text-white shadow-lg flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 animate-spin" />
                <span>Thinking...</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 text-xs text-[var(--danger)]">
              {errorMsg}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Adaptive Floating Capsule Prompt Bar */}
        <div className="p-2.5 sm:p-4 pb-[max(4.75rem,calc(env(safe-area-inset-bottom)+3.8rem))] lg:pb-4 border-t border-[var(--glass-border-subtle)] bg-transparent shrink-0">
          {imagePreviewUrl && (
            <div className="flex items-center gap-2 p-2 mb-2 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border)] w-fit">
              <img
                src={imagePreviewUrl}
                alt="Uploaded preview"
                className="w-10 h-10 rounded-xl object-cover border border-[var(--glass-border)]"
              />
              <span className="text-xs text-[var(--text-secondary)]">Image attached</span>
              <button
                type="button"
                onClick={() => {
                  setImageBase64(null);
                  setImageMimeType(null);
                  setImagePreviewUrl(null);
                }}
                aria-label="Remove attached image"
                className="p-1 text-[var(--danger)] hover:bg-black/5 dark:hover:bg-white/10 rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {voiceNote && <p className="text-[11px] text-[var(--warning)] mb-1 px-2">{voiceNote}</p>}

          <div className="flex flex-wrap items-center justify-center gap-1.5 mb-1.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => setPhoneticMode((m) => (m === 'gu' ? 'off' : 'gu'))}
              className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                phoneticMode === 'gu' ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-secondary)]'
              }`}
            >
              અ ગુજરાતી {phoneticMode === 'gu' ? 'ON' : 'Keyboard'}
            </button>
            <button
              type="button"
              onClick={() => setPhoneticMode((m) => (m === 'hi' ? 'off' : 'hi'))}
              className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                phoneticMode === 'hi' ? 'glass-button-primary text-white' : 'glass-button text-[var(--text-secondary)]'
              }`}
            >
              अ हिन्दी {phoneticMode === 'hi' ? 'ON' : ''}
            </button>
            {/[a-zA-Z]/.test(input) && input.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setInput(transliterateRomanToGujarati(input))}
                className="glass-button px-2 py-0.5 rounded-full text-[var(--accent)] font-medium cursor-pointer"
              >
                Roman → ગુજરાતી
              </button>
            )}
          </div>

          <div className="neon-capsule-glow rounded-full px-3 py-2 sm:px-4 sm:py-2.5 flex items-center gap-2 sm:gap-3 w-full max-w-4xl mx-auto">
            <div className="w-6 h-6 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleImagePick(e.target.files?.[0])}
            />

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => {
                const rawVal = e.target.value;
                setInput(
                  phoneticMode !== 'off'
                    ? transliterateCompletedWordOnSpace(input, rawVal, phoneticMode)
                    : rawVal
                );
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                listening
                  ? t(data.settings.language, 'listeningSpeakNow')
                  : t(data.settings.language, 'askAuraaPlaceholder')
              }
              className="bg-transparent border-none outline-none flex-1 min-w-0 px-1 text-sm font-indic text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none max-h-28 overflow-y-auto"
            />

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach handwriting photo, image, or timetable"
                title="Attach handwriting photo, image, or timetable"
                className="w-8 h-8 rounded-full glass-button flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !highThinking;
                  setHighThinking(next);
                  setSelectedModel(next ? 'gemini-4-carbon' : 'gemini-4-hydrogen');
                }}
                className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                  highThinking
                    ? 'glass-button-primary text-white'
                    : 'glass-button text-[var(--text-secondary)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{highThinking ? 'DeepThink' : 'Balanced'}</span>
              </button>

              <button
                type="button"
                onClick={handleVoiceToggle}
                aria-label="Toggle voice input"
                title={listening ? 'Stop listening' : 'Voice input'}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all border ${
                  listening
                    ? 'bg-rose-500 text-white animate-pulse border-rose-400'
                    : 'glass-button text-[var(--accent)]'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span className="text-[11px] font-medium hidden sm:inline">Mic</span>
              </button>

              <button
                type="button"
                disabled={sending || (!input.trim() && !imageBase64)}
                onClick={() => handleSend()}
                aria-label="Send query"
                title="Send"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full glass-button-primary flex items-center justify-center text-white disabled:opacity-30 transition-all active:scale-90"
              >
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <LiquidGlassToastStack toasts={toasts} />
    </div>
  );
};
