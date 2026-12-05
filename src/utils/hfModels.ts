export type HfModelCategory =
  | 'assistant'
  | 'gujarati'
  | 'speech'
  | 'tts'
  | 'handwriting_ocr'
  | 'vision'
  | 'embeddings';

export interface HfModelCatalogEntry {
  id: string;
  name: string;
  category: HfModelCategory;
  license: string;
  commercialUse: boolean;
  paramsB: number;
  ramNeededGb: number;
  executionMode: 'hf_free_api' | 'local_lightweight' | 'cloud_only';
  gujaratiSupport: 'strong' | 'partial' | 'english_only';
  speedTier: 'fast' | 'balanced' | 'heavy';
  privacyNote: string;
  summary: string;
  downloads?: number;
  likes?: number;
}

export interface HardwareCompatibilityResult {
  localCompatible: boolean;
  recommendedRoute: 'local_or_api' | 'free_cloud_api_only';
  badge: string;
  reason: string;
}

/**
 * Evaluate whether a model can run locally on a 8GB RAM + Intel UHD Windows PC
 * without freezing the OS, or must be routed through Free Cloud Inference API.
 */
export function evaluateHardwareCompatibility(
  paramsB: number,
  ramNeededGb: number,
  pcRamGb = 8
): HardwareCompatibilityResult {
  if (ramNeededGb <= 2.2 && paramsB <= 0.6) {
    return {
      localCompatible: true,
      recommendedRoute: 'local_or_api',
      badge: '8GB RAM Safe',
      reason: `Needs ~${ramNeededGb.toFixed(1)} GB RAM — safe for lightweight local or API use.`,
    };
  }
  return {
    localCompatible: false,
    recommendedRoute: 'free_cloud_api_only',
    badge: 'Cloud API Only (8GB PC)',
    reason: `Needs ~${ramNeededGb.toFixed(0)} GB RAM (${paramsB}B params) — too heavy for ${pcRamGb}GB Intel UHD local execution; route via Hugging Face Inference API.`,
  };
}

/**
 * Verified free & open-weight Hugging Face models compatible with MY DAY OS (Raa's Diary).
 * Never pretends models are installed locally; accurately states license, Gujarati support, and limits.
 */
export const VERIFIED_HF_MODELS: HfModelCatalogEntry[] = [
  {
    id: 'Qwen/Qwen2.5-72B-Instruct',
    name: 'Qwen 2.5 72B Instruct',
    category: 'assistant',
    license: 'Qwen License (Open Weight)',
    commercialUse: true,
    paramsB: 72,
    ramNeededGb: 145,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'partial',
    speedTier: 'balanced',
    privacyNote: 'Runs on Hugging Face Inference Providers; private diary text requires explicit consent.',
    summary: 'Strong reasoning, daily planning, and structured JSON action proposals via HF Free API.',
  },
  {
    id: 'meta-llama/Llama-3.3-70B-Instruct',
    name: 'Llama 3.3 70B Instruct',
    category: 'assistant',
    license: 'Llama 3.3 Community',
    commercialUse: true,
    paramsB: 70,
    ramNeededGb: 140,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'partial',
    speedTier: 'balanced',
    privacyNote: 'Cloud inference via HF Router; redact private journal context unless opted in.',
    summary: 'High-accuracy general assistant and daily audit summarization.',
  },
  {
    id: 'google/gemma-2-9b-it',
    name: 'Gemma 2 9B Instruct',
    category: 'gujarati',
    license: 'Gemma Terms of Use',
    commercialUse: true,
    paramsB: 9,
    ramNeededGb: 18,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'strong',
    speedTier: 'fast',
    privacyNote: 'Cloud API; fast responses for bilingual Gujarati + English diary cleanup.',
    summary: 'Compact multilingual instruction model with reliable Gujarati and English writing cleanup.',
  },
  {
    id: 'mistralai/Mistral-7B-Instruct-v0.3',
    name: 'Mistral 7B Instruct v0.3',
    category: 'assistant',
    license: 'Apache 2.0',
    commercialUse: true,
    paramsB: 7,
    ramNeededGb: 14,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'partial',
    speedTier: 'fast',
    privacyNote: 'Permissive Apache 2.0 license; fast free-tier API inference.',
    summary: 'Fast open-weight assistant for tasks, schedules, and concise summaries.',
  },
  {
    id: 'facebook/nllb-200-distilled-600M',
    name: 'NLLB-200 Distilled 600M',
    category: 'gujarati',
    license: 'CC-BY-NC-4.0',
    commercialUse: false,
    paramsB: 0.6,
    ramNeededGb: 2.0,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'strong',
    speedTier: 'fast',
    privacyNote: 'Non-commercial research license; supports native Gujarati (guj_Gujr) translation.',
    summary: '200-language neural translator with dedicated Gujarati ↔ English support.',
  },
  {
    id: 'openai/whisper-large-v3-turbo',
    name: 'Whisper Large v3 Turbo',
    category: 'speech',
    license: 'MIT',
    commercialUse: true,
    paramsB: 0.8,
    ramNeededGb: 4.5,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'strong',
    speedTier: 'fast',
    privacyNote: 'MIT open-source speech model; supports Gujarati and English dictation.',
    summary: 'Accurate multilingual speech-to-text for Voice-to-Handwriting and Diary dictation.',
  },
  {
    id: 'facebook/mms-tts-guj',
    name: 'Meta MMS Gujarati TTS',
    category: 'tts',
    license: 'CC-BY-NC-4.0',
    commercialUse: false,
    paramsB: 0.1,
    ramNeededGb: 0.8,
    executionMode: 'local_lightweight',
    gujaratiSupport: 'strong',
    speedTier: 'fast',
    privacyNote: 'Lightweight (~0.8 GB RAM); native Gujarati text-to-speech pronunciation.',
    summary: 'Native Gujarati voice synthesis model for reading back Gujarati diary reflections.',
  },
  {
    id: 'microsoft/trocr-base-handwritten',
    name: 'TrOCR Base Handwritten',
    category: 'handwriting_ocr',
    license: 'MIT',
    commercialUse: true,
    paramsB: 0.33,
    ramNeededGb: 1.6,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'english_only',
    speedTier: 'fast',
    privacyNote: 'English-only handwritten line OCR. Gujarati OCR & personal glyph synthesis use Gemini Vision + local ink extractor.',
    summary: 'Open-weight English handwriting OCR benchmark (English script only).',
  },
  {
    id: 'Qwen/Qwen2.5-VL-7B-Instruct',
    name: 'Qwen 2.5 VL 7B Vision',
    category: 'vision',
    license: 'Qwen Research / Apache 2.0',
    commercialUse: true,
    paramsB: 7,
    ramNeededGb: 16,
    executionMode: 'hf_free_api',
    gujaratiSupport: 'partial',
    speedTier: 'balanced',
    privacyNote: 'Vision-language model for scanned notebook page & timetable understanding via HF API.',
    summary: 'Understands handwritten notebook photos, schedules, and structured documents.',
  },
  {
    id: 'BAAI/bge-m3',
    name: 'BGE-M3 Multilingual Embeddings',
    category: 'embeddings',
    license: 'MIT',
    commercialUse: true,
    paramsB: 0.56,
    ramNeededGb: 2.1,
    executionMode: 'local_lightweight',
    gujaratiSupport: 'strong',
    speedTier: 'fast',
    privacyNote: 'MIT license; 100+ language semantic search including Gujarati & English notes.',
    summary: 'Multilingual semantic embeddings for AI Memory Vault & Diary search.',
  },
];

export function filterHfCatalog(
  models: HfModelCatalogEntry[],
  query = '',
  category?: HfModelCategory | 'all'
): HfModelCatalogEntry[] {
  const q = query.trim().toLowerCase();
  return models.filter((m) => {
    if (category && category !== 'all' && m.category !== category) return false;
    if (!q) return true;
    return (
      m.id.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.summary.toLowerCase().includes(q) ||
      m.license.toLowerCase().includes(q)
    );
  });
}
