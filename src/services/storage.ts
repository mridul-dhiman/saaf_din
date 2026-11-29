import { logger } from './logger';

/**
 * Every localStorage key the app uses, in one place. Day-scoped keys take a date from
 * `localDateKey()`, so "today" follows the user's clock rather than UTC.
 */
export const STORAGE_KEYS = {
  profile: 'saafdin_profile',
  isDemo: 'saafdin_is_demo',
  authUid: 'saafdin_auth_uid',
  language: 'saafdin_lang',
  adoptedSwaps: 'saafdin_adopted_swaps',
  forecastCachePrefix: 'saafdin_forecast_cache',
  /** The day's plan with completion state, as last shown on Today. */
  dailyPlan: (date: string) => `saafdin_plan_${date}_full`,
  /** Actions the user added from the Assistant or the Simulator. */
  customPlanActions: (date: string) => `saafdin_custom_plan_actions_${date}`,
  /** Same-day cache of a validated Gemini plan for one profile. */
  geminiPlan: (rulesVersion: number, date: string, profileHash: string) =>
    `saafdin_plan_v${rulesVersion}_${date}_${profileHash}`,
} as const;

/** The local calendar date as YYYY-MM-DD. */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Reads and parses a JSON value. Returns null when the key is missing, the value is not
 * valid JSON, or storage is unavailable (private mode, quota), so callers never throw.
 */
export function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch (e) {
    logger.warn(`Could not read ${key} from localStorage:`, e);
    return null;
  }
}

/** Serialises and stores a value; failures are logged, never thrown. */
export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    logger.warn(`Could not write ${key} to localStorage:`, e);
  }
}

/** Reads a plain string value, or null when missing or unavailable. */
export function readString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Stores a plain string value; failures are logged, never thrown. */
export function writeString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    logger.warn(`Could not write ${key} to localStorage:`, e);
  }
}
