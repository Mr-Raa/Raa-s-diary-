import {
  evaluateHardwareCompatibility,
  filterHfCatalog,
  type HfModelCatalogEntry,
  type HfModelCategory,
  VERIFIED_HF_MODELS,
} from '../src/utils/hfModels';

export function getHfToken(): string | null {
  const raw = (process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN || '').trim();
  if (!raw || raw === 'YOUR_HUGGINGFACE_API_KEY_HERE') return null;
  return raw;
}

export function getAiProviderStatus(activeHfModel?: string) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiConfigured = Boolean(geminiKey && geminiKey !== 'YOUR_GEMINI_API_KEY_HERE');
  const huggingfaceConfigured = Boolean(getHfToken());
  return {
    geminiConfigured,
    huggingfaceConfigured,
    activeHfModel: activeHfModel || 'Qwen/Qwen2.5-72B-Instruct',
    offlineFallbackReady: true,
    pcProfile: {
      ramGb: 8,
      gpu: 'Intel UHD Integrated',
      recommendation:
        'Use Cloud Free API for 7B–72B chat/vision models; reserve local inference for lightweight <=0.6B models only.',
    },
  };
}

export async function discoverHuggingFaceModels(params: {
  query?: string;
  category?: HfModelCategory | 'all';
}): Promise<{
  source: 'huggingface_hub_live' | 'curated_offline_fallback';
  models: Array<HfModelCatalogEntry & { compatibility: ReturnType<typeof evaluateHardwareCompatibility> }>;
}> {
  const curated = filterHfCatalog(VERIFIED_HF_MODELS, params.query || '', params.category || 'all').map(
    (m) => ({
      ...m,
      compatibility: evaluateHardwareCompatibility(m.paramsB, m.ramNeededGb, 8),
    })
  );

  const q = (params.query || '').trim();
  if (!q && (!params.category || params.category === 'all')) {
    return { source: 'curated_offline_fallback', models: curated };
  }

  try {
    const searchUrl = new URL('https://huggingface.co/api/models');
    if (q) searchUrl.searchParams.set('search', q);
    searchUrl.searchParams.set('limit', '8');
    searchUrl.searchParams.set('sort', 'downloads');
    searchUrl.searchParams.set('direction', '-1');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(searchUrl.toString(), { signal: ctrl.signal });
    clearTimeout(timer);

    if (!res.ok) {
      return { source: 'curated_offline_fallback', models: curated };
    }

    const remote = (await res.json()) as Array<{
      id?: string;
      modelId?: string;
      downloads?: number;
      likes?: number;
      pipeline_tag?: string;
      tags?: string[];
    }>;

    const existingIds = new Set(curated.map((c) => c.id));
    const remoteMapped = (Array.isArray(remote) ? remote : [])
      .map((item) => {
        const id = item.id || item.modelId || '';
        if (!id || existingIds.has(id)) return null;
        const licenseTag = (item.tags || []).find((t) => t.startsWith('license:'));
        const license = licenseTag ? licenseTag.replace('license:', '').toUpperCase() : 'Check HF Card';
        const hasGuj = (item.tags || []).some((t) => t === 'gu' || t.includes('gujarati'));
        const category: HfModelCategory =
          item.pipeline_tag === 'automatic-speech-recognition'
            ? 'speech'
            : item.pipeline_tag === 'text-to-speech'
              ? 'tts'
              : item.pipeline_tag === 'image-text-to-text'
                ? 'vision'
                : item.pipeline_tag === 'feature-extraction'
                  ? 'embeddings'
                  : hasGuj
                    ? 'gujarati'
                    : 'assistant';

        const entry: HfModelCatalogEntry = {
          id,
          name: id.split('/').pop() || id,
          category,
          license,
          commercialUse: !license.includes('NC'),
          paramsB: 7,
          ramNeededGb: 14,
          executionMode: 'hf_free_api',
          gujaratiSupport: hasGuj ? 'strong' : 'partial',
          speedTier: 'balanced',
          privacyNote: 'Live Hugging Face Hub search result — verify model card & terms before production use.',
          summary: `Pipeline: ${item.pipeline_tag || 'text-generation'} • ${(item.downloads || 0).toLocaleString()} downloads`,
          downloads: item.downloads || 0,
          likes: item.likes || 0,
        };
        return {
          ...entry,
          compatibility: evaluateHardwareCompatibility(entry.paramsB, entry.ramNeededGb, 8),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return {
      source: 'huggingface_hub_live',
      models: [...curated, ...remoteMapped].slice(0, 16),
    };
  } catch {
    return { source: 'curated_offline_fallback', models: curated };
  }
}

export async function callHuggingFaceChat(params: {
  modelId: string;
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<{ ok: true; text: string; modelId: string } | { ok: false; reason: string }> {
  const token = getHfToken();
  if (!token) {
    return { ok: false, reason: 'missing_hf_token' };
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 18000);
    const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
    if (params.systemPrompt) {
      messages.push({ role: 'system', content: params.systemPrompt });
    }
    messages.push({ role: 'user', content: params.userPrompt });

    const res = await fetch('https://router.huggingface.co/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: params.modelId || 'Qwen/Qwen2.5-72B-Instruct',
        messages,
        temperature: params.temperature ?? 0.35,
        max_tokens: params.maxTokens ?? 700,
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, reason: `hf_http_${res.status}: ${errText.slice(0, 140)}` };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { ok: false, reason: 'hf_empty_response' };
    }
    return { ok: true, text: content, modelId: params.modelId };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'hf_network_error',
    };
  }
}

export async function testHuggingFaceModel(modelId: string) {
  const start = Date.now();
  const token = getHfToken();
  if (!token) {
    return {
      ok: false,
      modelId,
      latencyMs: Date.now() - start,
      status: 'api_key_missing',
      message:
        'HUGGINGFACE_API_KEY (or HF_TOKEN) is not set in server .env. Add a free Hugging Face read token in .env (server-side only) to enable live HF inference.',
    };
  }

  const res = await callHuggingFaceChat({
    modelId,
    userPrompt: 'Reply with OK in 3 words.',
    temperature: 0.1,
    maxTokens: 20,
  });

  if (res.ok) {
    return {
      ok: true,
      modelId,
      latencyMs: Date.now() - start,
      status: 'connected',
      message: `Connected cleanly (${res.text})`,
    };
  }

  return {
    ok: false,
    modelId,
    latencyMs: Date.now() - start,
    status: 'unavailable',
    message: res.reason,
  };
}
