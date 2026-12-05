import { GoogleGenAI } from '@google/genai';
import {
  transliterateRomanToGujarati,
  transliterateRomanToHindi,
} from '../src/utils/indicTransliteration';
import { callHuggingFaceChat } from './hfRouter';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE') return null;
  return new GoogleGenAI({ apiKey });
}

export type JournalAssistAction =
  | 'cleanup_preserve_meaning'
  | 'suggest_title'
  | 'summarize'
  | 'translate_gujarati'
  | 'translate_hindi'
  | 'translate_english'
  | 'translate_language';

export type NoteAssistAction = 'summarize' | 'action_items' | 'clean_structure' | 'polish_grammar';

function heuristicCleanupPreserveMeaning(text: string): string {
  const cleaned = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      return /[.!?।…]$/.test(cap) ? cap : `${cap}.`;
    })
    .filter(Boolean)
    .join('\n\n');
  return cleaned || text;
}

function heuristicSuggestTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Daily Reflection';
  const words = clean.split(' ').slice(0, 7).join(' ').replace(/[.,!?;:]+$/, '');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function heuristicSummarize(text: string): string {
  const sentences = text
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 2) return sentences.join(' ');
  return sentences.slice(0, 3).map((s) => `• ${s}`).join('\n');
}

function heuristicActionItems(text: string): string[] {
  const lines = text
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 4);
  if (lines.length === 0) return [];
  return lines.slice(0, 8);
}

export async function assistJournalText(params: {
  text: string;
  action: JournalAssistAction;
  languageHint?: string;
  targetLanguage?: string;
  hfModelId?: string;
}): Promise<{ result: string; mode: 'ai' | 'huggingface' | 'offline-fallback' }> {
  const raw = params.text.trim();
  if (!raw) {
    return { result: '', mode: 'offline-fallback' };
  }

  const targetName = params.targetLanguage?.trim() || 'Gujarati';
  const prompts: Record<JournalAssistAction, string> = {
    cleanup_preserve_meaning:
      'Fix punctuation, capitalization, sentence boundaries, and paragraph breaks ONLY. Keep the author’s exact voice, language (Gujarati, Hindi, Marathi, Tamil, Bengali, English, or mixed), meaning, and personal feelings intact. Do NOT invent new events or rewrite the story. Return only the cleaned text.',
    suggest_title:
      'Generate one short, warm, personal diary title (3 to 7 words) matching the language and tone of this entry. Return ONLY the title.',
    summarize:
      'Write a concise 2-3 bullet summary capturing the key moments and feelings of this diary entry in its original language. Return only the summary.',
    translate_gujarati:
      'Translate this journal entry naturally into warm, conversational Gujarati (Unicode script), preserving personal tone and details. Return only the translation.',
    translate_hindi:
      'Translate this journal entry naturally into warm, conversational Hindi (Devanagari Unicode script), preserving personal tone and details. Return only the translation.',
    translate_english:
      'Translate this journal entry naturally into clear, warm English, preserving personal tone and details. Return only the translation.',
    translate_language:
      `Translate this journal entry naturally into fluent ${targetName}, preserving personal tone and details. Return only the translation.`,
  };

  if (params.hfModelId) {
    const hfRes = await callHuggingFaceChat({
      modelId: params.hfModelId,
      systemPrompt: prompts[params.action],
      userPrompt: `Language hint: ${params.languageHint || 'auto'}\n\n---\n${raw}`,
    });
    if (hfRes.ok) {
      return { result: hfRes.text, mode: 'huggingface' };
    }
  }

  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `${prompts[params.action]}\n\nLanguage hint: ${params.languageHint || 'auto'}\n\n---\n${raw}`,
      });
      const text = response.text?.trim();
      if (text) return { result: text, mode: 'ai' };
    } catch {
      // Fallback safely below
    }
  }

  if (params.action === 'cleanup_preserve_meaning') {
    return { result: heuristicCleanupPreserveMeaning(raw), mode: 'offline-fallback' };
  }
  if (params.action === 'suggest_title') {
    return { result: heuristicSuggestTitle(raw), mode: 'offline-fallback' };
  }
  if (params.action === 'summarize') {
    return { result: heuristicSummarize(raw), mode: 'offline-fallback' };
  }
  if (params.action === 'translate_gujarati') {
    return { result: transliterateRomanToGujarati(raw), mode: 'offline-fallback' };
  }
  if (params.action === 'translate_hindi') {
    return { result: transliterateRomanToHindi(raw), mode: 'offline-fallback' };
  }
  return {
    result: `[Offline mode — connect GEMINI_API_KEY for AI translation]\n\n${raw}`,
    mode: 'offline-fallback',
  };
}

export async function assistNoteContent(params: {
  title: string;
  content: string;
  action: NoteAssistAction;
}): Promise<{ result: string; tasks?: string[]; mode: 'ai' | 'offline-fallback' }> {
  const raw = params.content.trim();
  if (!raw) {
    return { result: '', tasks: [], mode: 'offline-fallback' };
  }

  const ai = getGeminiClient();
  if (ai) {
    const instructions: Record<NoteAssistAction, string> = {
      summarize: 'Summarize this note cleanly in 2-4 crisp bullet points preserving exact facts.',
      action_items:
        'Extract concrete, actionable tasks from this note. Return a JSON array of short strings (max 8 items), nothing else.',
      clean_structure:
        'Reorganize this note into clear headings and bullet points without dropping any factual information.',
      polish_grammar:
        'Fix grammar, spelling, and formatting clarity while keeping the exact meaning and language.',
    };
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `${instructions[params.action]}\n\nTitle: ${params.title}\n\n${raw}`,
      });
      const out = response.text?.trim();
      if (out) {
        if (params.action === 'action_items') {
          const jsonMatch = out.match(/\[[\s\S]*\]/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (Array.isArray(parsed)) {
              const tasks = parsed.map((x) => String(x).trim()).filter(Boolean).slice(0, 8);
              return { result: tasks.map((t) => `• ${t}`).join('\n'), tasks, mode: 'ai' };
            }
          }
        }
        return { result: out, mode: 'ai' };
      }
    } catch {
      // Fallback below
    }
  }

  if (params.action === 'action_items') {
    const tasks = heuristicActionItems(raw);
    return {
      result: tasks.map((t) => `• ${t}`).join('\n') || 'No clear checklist items detected.',
      tasks,
      mode: 'offline-fallback',
    };
  }
  if (params.action === 'summarize') {
    return { result: heuristicSummarize(raw), mode: 'offline-fallback' };
  }
  return { result: heuristicCleanupPreserveMeaning(raw), mode: 'offline-fallback' };
}

export interface RecognizedGlyphBox {
  char: string;
  box2d: [number, number, number, number];
}

export interface HandwritingPhotoRecognitionResult {
  mode: 'ai' | 'offline-fallback';
  detectedLanguage: string;
  styleSummary: string;
  suggestedSlantDeg: number;
  suggestedLetterSpacing: number;
  transcribedText: string;
  glyphDetections: RecognizedGlyphBox[];
}

export async function analyzeHandwritingPhoto(params: {
  imageBase64: string;
  imageMimeType: string;
  languageHint?: string;
}): Promise<HandwritingPhotoRecognitionResult> {
  const fallback: HandwritingPhotoRecognitionResult = {
    mode: 'offline-fallback',
    detectedLanguage: params.languageHint || 'auto',
    styleSummary: 'Local ink & slant calibration active (connect GEMINI_API_KEY on server for full AI letter recognition).',
    suggestedSlantDeg: -3,
    suggestedLetterSpacing: 0.4,
    transcribedText: '',
    glyphDetections: [],
  };

  const ai = getGeminiClient();
  if (!ai || !params.imageBase64) {
    return fallback;
  }

  try {
    const prompt = `Inspect this photo of handwritten notes carefully.
Return STRICT JSON with NO markdown wrapper using these exact keys:
{
  "detectedLanguage": "English | Gujarati | Hindi | Mixed",
  "styleSummary": "Brief 1-sentence description of nib pressure, loops, slant & spacing",
  "suggestedSlantDeg": number between -8 and 5,
  "suggestedLetterSpacing": number between 0 and 1.2,
  "transcribedText": "Exact transcription of what is handwritten in the image (keep Gujarati/Hindi/English accurately)",
  "glyphDetections": [
    { "char": "A", "box2d": [ymin, xmin, ymax, xmax] }
  ]
}
For "glyphDetections", detect up to 40 of the clearest individual handwritten characters visible in the photo (preferring distinct uppercase letters, lowercase letters, digits, or Gujarati/Hindi base characters like અ, ક, મ, ત) with normalized 0..1000 bounding boxes [ymin, xmin, ymax, xmax] around each single character.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: params.imageMimeType || 'image/jpeg', data: params.imageBase64 } },
            { text: prompt },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const rawText = response.text?.trim() || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;
    const parsed = JSON.parse(jsonMatch[0]) as Partial<HandwritingPhotoRecognitionResult>;
    const rawDetections = Array.isArray(parsed.glyphDetections) ? parsed.glyphDetections : [];
    const glyphDetections: RecognizedGlyphBox[] = rawDetections
      .filter(
        (d): d is RecognizedGlyphBox =>
          Boolean(d && typeof d.char === 'string' && d.char.trim() && Array.isArray(d.box2d) && d.box2d.length === 4)
      )
      .slice(0, 48);

    return {
      mode: 'ai',
      detectedLanguage: String(parsed.detectedLanguage || params.languageHint || 'Mixed'),
      styleSummary: String(parsed.styleSummary || 'AI Vision handwriting profile calibrated.'),
      suggestedSlantDeg: Math.max(-9, Math.min(6, Number(parsed.suggestedSlantDeg ?? -3))),
      suggestedLetterSpacing: Math.max(0, Math.min(2, Number(parsed.suggestedLetterSpacing ?? 0.4))),
      transcribedText: String(parsed.transcribedText || '').trim(),
      glyphDetections,
    };
  } catch (err) {
    console.warn('Handwriting AI recognition fallback:', err);
    return fallback;
  }
}
