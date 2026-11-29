import type { HourlyForecast, HourlyForecastPoint, PlannedAction, Profile } from '../types';
import type { DayWindowsResult } from '../lib/aqi';
import { generateRuleBasedPlan, EnrichedAction } from '../lib/impact/rulePlanner';
import { computeActionImpact, makePm25Lookup } from '../lib/impact';
import {
  validatePlan,
  validateRoomFindings,
  validateAssistantReply,
  RoomFinding,
  ValidatedAssistantReply,
} from '../lib/ai';
import { logger } from './logger';
import { STORAGE_KEYS, localDateKey, readJson, writeJson } from './storage';
import { callWithRetry, createJsonModel } from './geminiClient';
import {
  allowedForecastValues,
  assistantReplySchema,
  assistantRequest,
  assistantSystemInstruction,
  planRequest,
  planResponseSchema,
  planSystemInstruction,
  roomScanRequest,
  roomScanResponseSchema,
  ROOM_SCAN_SYSTEM_INSTRUCTION,
  SwapPromptInfo,
} from './geminiPrompts';

export { GEMINI_MODEL } from './geminiClient';
export type { SwapPromptInfo } from './geminiPrompts';

/** Version of the plan validation rules; part of the same-day plan cache key. */
const PLAN_RULES_VERSION = 2;

/** Deterministic hash of a string, for cache keys. */
function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

/** Where a daily plan came from: Gemini (live or cached today) or the rule-based fallback. */
export type PlanSource = 'gemini' | 'rules';

export interface GeneratedPlan {
  source: PlanSource;
  actions: EnrichedAction[];
}

/**
 * Asks Gemini for today's plan and validates it; falls back to the rule-based plan when
 * no valid plan arrives. Impact figures always come from the impact model, never Gemini.
 */
export async function generatePlan(
  profile: Profile,
  forecastPoints: HourlyForecastPoint[],
  windows: DayWindowsResult,
  adoptedSwaps: SwapPromptInfo[] = [],
): Promise<GeneratedPlan> {
  // Adopted swaps are part of the prompt, so they must be part of the cache key.
  // PLAN_RULES_VERSION is in the key so plans validated under older rules are not reused.
  const profileHash = hashString(JSON.stringify({ profile, adoptedSwaps }));
  const cacheKey = STORAGE_KEYS.geminiPlan(PLAN_RULES_VERSION, localDateKey(), profileHash);
  const getHourlyPm25 = makePm25Lookup(forecastPoints);
  const withImpact = (actions: PlannedAction[]): EnrichedAction[] =>
    actions.map((act) => ({ ...act, impact: computeActionImpact(act, profile, getHourlyPm25) }));

  // Check today's cache first to protect quota
  const cached = readJson<PlannedAction[]>(cacheKey);
  if (Array.isArray(cached)) {
    return { source: 'gemini', actions: withImpact(cached) };
  }

  const actions = await callWithRetry<PlannedAction[]>({
    label: 'Gemini plan',
    model: createJsonModel(planResponseSchema, planSystemInstruction(profile), 0.2),
    request: (hint) => planRequest(profile, forecastPoints, windows, adoptedSwaps, hint),
    judge: (json) => {
      const result = validatePlan(json, profile, windows);
      return result.success && result.actions && result.actions.length >= 2
        ? { accept: result.actions }
        : { retry: result.error || 'Schema validation failed' };
    },
    failureHint: 'Network or parse error',
  });

  if (actions) {
    // Cache the raw planned actions; impact is recomputed from the forecast on read
    writeJson(cacheKey, actions);
    return { source: 'gemini', actions: withImpact(actions) };
  }

  logger.info('Falling back to rule-based daily plan.');
  return { source: 'rules', actions: generateRuleBasedPlan(profile, forecastPoints, windows) };
}

export const generateGeminiPlan = generatePlan;

/**
 * Asks Gemini vision to audit a room photo. Invalid findings are dropped rather than
 * defaulted, so markers and the list match 1-to-1. Returns null for no usable result,
 * so the UI can show its "inconclusive" state.
 */
export async function analyseRoom(base64Image: string): Promise<RoomFinding[] | null> {
  const base64Data = base64Image.split(',')[1] || '';
  if (!base64Data || base64Image.startsWith('data:image/svg+xml')) {
    return null;
  }

  return callWithRetry<RoomFinding[]>({
    label: 'Room scan',
    model: createJsonModel(roomScanResponseSchema, ROOM_SCAN_SYSTEM_INSTRUCTION, 0.2),
    request: (hint) => roomScanRequest(base64Data, hint),
    judge: (json) => {
      // An empty list is a legitimate answer (nothing room-like in the photo): show
      // "inconclusive" rather than retrying, which tends to produce invented findings.
      if (Array.isArray(json) && json.length === 0) return { stop: null };
      const findings = validateRoomFindings(json);
      return findings && findings.length > 0
        ? { accept: findings }
        : { retry: 'Output contained invalid findings or numbers in copy' };
    },
    failureHint: 'Vision model error',
  });
}

/**
 * Asks Gemini a household air quality question. The reply may quote only numbers taken
 * from today's forecast; anything else fails validation.
 */
export async function askAssistant(
  question: string,
  profile: Profile,
  forecast: HourlyForecast | null,
  windows: DayWindowsResult,
  currentPlan: EnrichedAction[] = [],
): Promise<ValidatedAssistantReply | null> {
  const allowed = allowedForecastValues(forecast, windows);

  return callWithRetry<ValidatedAssistantReply>({
    label: 'Assistant',
    model: createJsonModel(assistantReplySchema, assistantSystemInstruction(profile), 0.3),
    request: (hint) => assistantRequest(question, profile, forecast, windows, currentPlan, hint),
    judge: (json) => {
      const reply = validateAssistantReply(json, profile, allowed);
      return reply
        ? { accept: reply }
        : { retry: 'Contains unpermitted numbers or invalid action structure' };
    },
    failureHint: 'Assistant call error',
  });
}
