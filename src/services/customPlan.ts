import type { EnrichedAction } from '../lib/impact/rulePlanner';
import { STORAGE_KEYS, localDateKey, readJson, writeJson } from './storage';

/**
 * Actions the user adds to today's plan from the Assistant or the Simulator.
 * Stored per day in localStorage; Today merges them into the generated plan.
 */
const CUSTOM_ID_PREFIXES = ['chat_rec_', 'sim_'];

function todayKey(): string {
  return STORAGE_KEYS.customPlanActions(localDateKey());
}

/** True for ids created by addCustomPlanAction callers rather than by a planner. */
export function isCustomActionId(id: string): boolean {
  return CUSTOM_ID_PREFIXES.some((p) => id.startsWith(p));
}

export function loadCustomPlanActions(): EnrichedAction[] {
  const actions = readJson<EnrichedAction[]>(todayKey());
  return Array.isArray(actions) ? actions : [];
}

function save(actions: EnrichedAction[]): void {
  writeJson(todayKey(), actions);
}

/** Adds an action to today's plan, replacing any earlier action with the same id. */
export function addCustomPlanAction(action: EnrichedAction): void {
  save([...loadCustomPlanActions().filter((a) => a.id !== action.id), action]);
}

export function removeCustomPlanAction(id: string): void {
  save(loadCustomPlanActions().filter((a) => a.id !== id));
}
