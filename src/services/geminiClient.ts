import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  GenerativeModel,
  TypedSchema,
} from 'firebase/ai';
import { app } from './firebase';
import { logger } from './logger';

/**
 * Current Flash-class model in Firebase AI Logic.
 * Documentation: https://firebase.google.com/docs/ai-logic/models
 * The free tier allows about 500 requests/day on Flash Lite, against 20 on Flash.
 */
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

/** Each call gets one retry, carrying the reason the first answer was rejected. */
const MAX_ATTEMPTS = 2;

/** A JSON-mode Gemini model whose output must match `responseSchema`. */
export function createJsonModel(
  responseSchema: TypedSchema,
  systemInstruction: string,
  temperature: number,
): GenerativeModel {
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  return getGenerativeModel(ai, {
    model: GEMINI_MODEL,
    generationConfig: { responseMimeType: 'application/json', responseSchema, temperature },
    systemInstruction,
  });
}

/** Safely extracts a message string from an unknown thrown value. */
export function errorMessage(err: unknown, fallback = ''): string {
  if (err instanceof Error) return err.message || fallback;
  if (typeof err === 'string') return err || fallback;
  return fallback;
}

/** Quota exhaustion won't clear on retry, and a retry would spend another request. */
export function isQuotaError(err: unknown): boolean {
  const msg = errorMessage(err);
  return msg.includes('[429') || /quota/i.test(msg);
}

/** What to do with one parsed response. */
export type Verdict<T> =
  | { accept: T }
  /** Reject and retry; `hint` is passed to the next request. */
  | { retry: string }
  /** Stop without retrying and return `result` (e.g. a legitimate "nothing found"). */
  | { stop: T | null };

/**
 * Calls the model, parses its JSON and lets `judge` accept, retry or stop. A rejected
 * answer is retried once with a hint; a quota error stops immediately. Returns null when
 * no attempt produced an accepted answer, so callers can fall back.
 */
export async function callWithRetry<T>(options: {
  label: string;
  model: GenerativeModel;
  /** Builds the request; `hint` is '' on the first attempt. */
  request: (hint: string) => Parameters<GenerativeModel['generateContent']>[0];
  judge: (json: unknown) => Verdict<T>;
  /** Hint used when the call itself fails without a message. */
  failureHint: string;
}): Promise<T | null> {
  const { label, model, request, judge, failureHint } = options;
  let hint = '';

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await model.generateContent(request(hint));
      const verdict = judge(JSON.parse(response.response.text()) as unknown);
      if ('accept' in verdict) return verdict.accept;
      if ('stop' in verdict) return verdict.stop;
      hint = verdict.retry;
      logger.warn(`Attempt ${attempt}: ${label} rejected (${hint})`);
    } catch (err) {
      hint = errorMessage(err, failureHint);
      logger.warn(`Attempt ${attempt}: ${label} call failed:`, err);
      if (isQuotaError(err)) break;
    }
  }
  return null;
}
