import { describe, it, expect } from 'vitest';
import { computeDailyTotals } from '../dailyTotals';
import { computeActionImpact } from '../actionImpact';
import { makePm25Lookup } from '../exposure';
import type { EnrichedAction } from '../rulePlanner';
import type { Member, PlannedAction } from '../../../types';
import { MOCK_PROFILE, POINTS_24H } from './fixtures';

const MEMBERS: Member[] = [
  { id: 'a', name: 'Adult', ageGroup: 'adult', sensitivities: [] },
  { id: 'c', name: 'Child', ageGroup: 'child', sensitivities: [] },
];
const PROFILE = { ...MOCK_PROFILE, members: MEMBERS };
const lookup = makePm25Lookup(POINTS_24H);

function enrich(
  action: Omit<PlannedAction, 'params' | 'reason'> & Partial<PlannedAction>,
): EnrichedAction {
  const planned: PlannedAction = { params: {}, reason: 'r', ...action };
  return { ...planned, impact: computeActionImpact(planned, PROFILE, lookup) };
}

const purifier = (completed: boolean) =>
  enrich({
    id: 'p',
    type: 'run_purifier',
    memberId: null,
    start: '18:00',
    end: '21:00',
    title: 'Purifier',
    completed,
  });
const mask = (completed: boolean) =>
  enrich({
    id: 'm',
    type: 'wear_mask',
    memberId: 'a',
    start: '08:00',
    end: '09:00',
    title: 'Mask',
    params: { mask: 'n95', intensity: 'light' },
    completed,
  });
const noReceipt = (completed: boolean) =>
  enrich({
    id: 'v',
    type: 'ventilate',
    memberId: null,
    start: '13:00',
    end: '15:00',
    title: 'Vent',
    completed,
  });

describe('computeDailyTotals', () => {
  it('returns zeros and no cigarette figure for an empty plan', () => {
    const totals = computeDailyTotals([], MEMBERS, POINTS_24H);

    expect(totals).toMatchObject({
      totalCount: 0,
      completedCount: 0,
      completionPercentage: 0,
      qualifyingCount: 0,
      totalPm25AvoidedUg: 0,
      totalCo2SavedKg: 0,
      cigarettesAvoided: null,
    });
    expect(totals.memberSubtotals).toEqual({ a: 0, c: 0 });
  });

  it('counts only ticked actions towards totals', () => {
    const totals = computeDailyTotals([purifier(false), mask(true)], MEMBERS, POINTS_24H);

    expect(totals.completedCount).toBe(1);
    expect(totals.completionPercentage).toBe(50);
    expect(totals.totalPm25AvoidedUg).toBe(mask(true).impact.exposureAvoidedUg);
  });

  it('excludes ticked actions that have no receipt from the qualifying set', () => {
    const vent = noReceipt(true);
    expect(vent.impact.exposureAvoidedUg).toBeNull();

    const totals = computeDailyTotals([vent], MEMBERS, POINTS_24H);

    expect(totals.completedCount).toBe(1);
    expect(totals.qualifyingCount).toBe(0);
    expect(totals.cigarettesAvoided).toBeNull();
  });

  it("splits a household action across members using each member's computed share", () => {
    const act = purifier(true);
    const totals = computeDailyTotals([act], MEMBERS, POINTS_24H);
    const breakdown = act.impact.calculationBreakdown!.memberBreakdown!;

    expect(totals.memberSubtotals.a).toBe(breakdown.find((b) => b.memberId === 'a')!.avoidedUg);
    expect(totals.memberSubtotals.c).toBe(breakdown.find((b) => b.memberId === 'c')!.avoidedUg);
  });

  it('credits a member-specific action only to that member', () => {
    const totals = computeDailyTotals([mask(true)], MEMBERS, POINTS_24H);

    expect(totals.memberSubtotals.a).toBeGreaterThan(0);
    expect(totals.memberSubtotals.c).toBe(0);
  });

  it('omits the cigarette figure when there is no forecast to compute it from', () => {
    const totals = computeDailyTotals([mask(true)], MEMBERS, null);

    expect(totals.totalPm25AvoidedUg).toBeGreaterThan(0);
    expect(totals.cigarettesAvoided).toBeNull();
  });
});
