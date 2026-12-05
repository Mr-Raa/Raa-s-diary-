import React, { useEffect, useState } from 'react';
import { Check, Cpu, Globe, Search, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { api } from '../api/client';
import type { HfModelCatalogEntry, HfModelCategory, HardwareCompatibilityResult } from '../utils/hfModels';

type EnrichedHfModel = HfModelCatalogEntry & { compatibility: HardwareCompatibilityResult };

interface ProviderStatus {
  geminiConfigured: boolean;
  huggingfaceConfigured: boolean;
  activeHfModel: string;
  offlineFallbackReady: boolean;
  pcProfile: { ramGb: number; gpu: string; recommendation: string };
}

interface HfModelManagerPanelProps {
  activeModelId?: string;
  onSelectModel: (modelId: string) => void;
}

const CATEGORIES: Array<{ id: HfModelCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'assistant', label: 'Assistant' },
  { id: 'gujarati', label: 'Gujarati' },
  { id: 'speech', label: 'Speech' },
  { id: 'tts', label: 'TTS' },
  { id: 'handwriting_ocr', label: 'Handwriting OCR' },
  { id: 'vision', label: 'Vision' },
  { id: 'embeddings', label: 'Embeddings' },
];

export const HfModelManagerPanel: React.FC<HfModelManagerPanelProps> = ({
  activeModelId,
  onSelectModel,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HfModelCategory | 'all'>('all');
  const [models, setModels] = useState<EnrichedHfModel[]>([]);
  const [source, setSource] = useState<string>('curated_offline_fallback');
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    modelId: string;
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);

  const loadModels = async (qVal = query, catVal = category) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (qVal.trim()) qs.set('q', qVal.trim());
      if (catVal && catVal !== 'all') qs.set('category', catVal);
      const res = await api.get<{
        status: ProviderStatus;
        source: string;
        models: EnrichedHfModel[];
      }>(`/api/ai/hf/models?${qs.toString()}`);
      setStatus(res.status);
      setSource(res.source);
      setModels(Array.isArray(res.models) ? res.models : []);
    } catch {
      // keep existing list if offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadModels('', 'all');
  }, []);

  const handleTest = async (modelId: string) => {
    setTestingId(modelId);
    setTestResult(null);
    try {
      const res = await api.post<{ ok: boolean; modelId: string; message: string; latencyMs: number }>(
        '/api/ai/hf/test',
        { modelId }
      );
      setTestResult(res);
    } catch (err) {
      setTestResult({
        modelId,
        ok: false,
        message: err instanceof Error ? err.message : 'Test request failed',
        latencyMs: 0,
      });
    } finally {
      setTestingId(null);
    }
  };

  const selected = activeModelId || status?.activeHfModel || 'Qwen/Qwen2.5-72B-Instruct';

  return (
    <div className="pt-4 border-t border-[var(--glass-border-subtle)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Globe className="w-4 h-4 text-[var(--accent)]" />
          <span>Hugging Face Free AI Model Router</span>
        </div>
        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] text-[var(--text-secondary)]">
          {source === 'huggingface_hub_live' ? 'HF Hub Live' : 'Verified Registry'}
        </span>
      </div>

      {/* Hardware + Provider Status */}
      <div className="p-3 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] space-y-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 font-medium">
            <Cpu className="w-3 h-3" /> 8GB RAM • Intel UHD Safe Mode
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
              status?.huggingfaceConfigured
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            <Zap className="w-3 h-3" />
            HF API: {status?.huggingfaceConfigured ? 'Token Connected' : 'Add HUGGINGFACE_API_KEY in .env'}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
              status?.geminiConfigured
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-slate-500/15 text-[var(--text-muted)]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Gemini Fallback: {status?.geminiConfigured ? 'Connected' : 'Not Set'}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-medium">
            <ShieldCheck className="w-3 h-3" /> Offline Engine: Always Ready
          </span>
        </div>
        <p className="text-[var(--text-muted)]">
          API keys stay strictly server-side (never exposed to browser). Large 7B–72B models run via Hugging Face Free Cloud Router without loading onto your 8GB RAM PC.
        </p>
      </div>

      {/* Search + Categories */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadModels(query, category);
            }}
            placeholder="Search Hugging Face models (e.g. gujarati, qwen, whisper)..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--glass-border-subtle)] text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadModels(query, category)}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl glass-button-primary text-xs font-semibold cursor-pointer shrink-0"
        >
          {loading ? 'Searching...' : 'Discover'}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setCategory(c.id);
              void loadModels(query, c.id);
            }}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
              category === c.id
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {testResult && (
        <div
          className={`p-2.5 rounded-xl text-xs border ${
            testResult.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
          }`}
        >
          <strong>{testResult.modelId}</strong> ({testResult.latencyMs}ms): {testResult.message}
        </div>
      )}

      {/* Model List */}
      <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
        {models.map((m) => {
          const isActive = selected === m.id;
          return (
            <div
              key={m.id}
              className={`p-3 rounded-2xl border transition-colors space-y-1.5 ${
                isActive
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                  : 'border-[var(--glass-border-subtle)] bg-[var(--surface-elevated)]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold flex items-center gap-1.5 flex-wrap">
                    <span>{m.name}</span>
                    <span className="text-[10px] font-mono opacity-70">{m.id}</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{m.summary}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTest(m.id)}
                    disabled={testingId === m.id}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium cursor-pointer"
                  >
                    {testingId === m.id ? 'Testing...' : 'Test'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectModel(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 ${
                      isActive ? 'bg-[var(--accent)] text-white' : 'bg-white/10 hover:bg-white/15'
                    }`}
                  >
                    {isActive && <Check className="w-3 h-3" />}
                    {isActive ? 'Active' : 'Use'}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                <span className="px-2 py-0.5 rounded-full bg-black/20">{m.license}</span>
                <span className="px-2 py-0.5 rounded-full bg-black/20">{m.compatibility.badge}</span>
                <span className="px-2 py-0.5 rounded-full bg-black/20">
                  Gujarati: {m.gujaratiSupport === 'strong' ? 'Strong' : m.gujaratiSupport === 'partial' ? 'Partial' : 'English Only'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
