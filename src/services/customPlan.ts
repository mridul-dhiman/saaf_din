import type { EnrichedAction } from '../lib/impact/rulePlanner';
import { logger } from './logger';

/**
 * Actions the user adds to today's plan from the Assistant or the Simulator.
 * Stored per day in localStorage; Today merges them into the generated plan.
 */
const CUSTOM_ID_PREFIXES = ['chat_rec_', 'sim_'];

function todayKey(): string {
  return `saafdin_custom_plan_actions_${new Date().toISOString().slice(0, 10)}`;
}

/** True for ids created by addCustomPlanAction callers rather than by a planner. */
export function isCustomActionId(id: string): boolean {
  return CUSTOM_ID_PREFIXES.some((p) => id.startsWith(p));
}

export function loadCustomPlanActions(): EnrichedAction[] {
  try {
    const raw = localStorage.getItem(todayKey());
    return raw ? (JSON.parse(raw) as EnrichedAction[]) : [];
  } catch (e) {
    logger.warn('Failed to read custom plan actions:', e);
    return [];
  }
}

function save(actions: EnrichedAction[]): void {
  try {
    localStorage.setItem(todayKey(), JSON.stringify(actions));
  } catch (e) {
    logger.warn('Failed to save custom plan actions:', e);
  }
}

/** Adds an action to today's plan, replacing any earlier action with the same id. */
export function addCustomPlanAction(action: EnrichedAction): void {
  save([...loadCustomPlanActions().filter((a) => a.id !== action.id), action]);
}

export function removeCustomPlanAction(id: string): void {
  save(loadCustomPlanActions().filter((a) => a.id !== id));
}
