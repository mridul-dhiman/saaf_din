import type { HourlyForecastPoint, Member } from '../../types';
import type { EnrichedAction } from './rulePlanner';
import { calcTotalCigarettesAvoided, formatCigarettes } from './cigarettes';
import { makePm25Lookup } from './exposure';

export interface DailyTotals {
  totalCount: number;
  completedCount: number;
  completionPercentage: number;
  /** Ticked actions that have at least one computed figure. */
  qualifyingCount: number;
  totalPm25AvoidedUg: number;
  totalCo2SavedKg: number;
  /** Exposure avoided per member id, including each member's share of household actions. */
  memberSubtotals: Record<string, number>;
  /** Formatted cigarette equivalents, or null when nothing qualifies or there is no forecast. */
  cigarettesAvoided: string | null;
}

/**
 * Totals for the Today impact card. Only ticked actions with a computed figure count;
 * actions without a receipt never contribute a number (see IMPACT_MODEL.md).
 */
export function computeDailyTotals(
  actions: EnrichedAction[],
  members: Member[],
  forecastPoints: HourlyForecastPoint[] | null,
): DailyTotals {
  const totalCount = actions.length;
  const completedCount = actions.filter((a) => a.completed).length;
  const completionPercentage = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const qualifying = actions.filter(
    (a) => a.completed && (a.impact.exposureAvoidedUg !== null || a.impact.co2SavedKg !== null),
  );

  const totalPm25AvoidedUg = qualifying.reduce(
    (acc, a) => acc + (a.impact.exposureAvoidedUg ?? 0),
    0,
  );
  const totalCo2SavedKg = Number(
    qualifying.reduce((acc, a) => acc + (a.impact.co2SavedKg ?? 0), 0).toFixed(1),
  );

  const memberSubtotals: Record<string, number> = {};
  for (const m of members) memberSubtotals[m.id] = 0;

  for (const act of qualifying) {
    if (act.memberId !== null) {
      if (act.impact.exposureAvoidedUg !== null && memberSubtotals[act.memberId] !== undefined) {
        memberSubtotals[act.memberId] += act.impact.exposureAvoidedUg;
      }
      continue;
    }
    // Household action: distribute using each member's own computed share
    for (const item of act.impact.calculationBreakdown?.memberBreakdown ?? []) {
      if (item.avoidedUg !== null && memberSubtotals[item.memberId] !== undefined) {
        memberSubtotals[item.memberId] += item.avoidedUg;
      }
    }
  }

  let cigarettesAvoided: string | null = null;
  if (forecastPoints && qualifying.length > 0) {
    const cigs = calcTotalCigarettesAvoided(qualifying, makePm25Lookup(forecastPoints));
    cigarettesAvoided = formatCigarettes(cigs);
  }

  return {
    totalCount,
    completedCount,
    completionPercentage,
    qualifyingCount: qualifying.length,
    totalPm25AvoidedUg,
    totalCo2SavedKg,
    memberSubtotals,
    cigarettesAvoided,
  };
}
