import { describe, it, expect } from 'vitest';
import { makePm25Lookup } from '../exposure';
import {
  ENV_FACTORS,
  EMISSION_FACTORS,
  PURIFIER_WATTS,
  GRID_KG_CO2_PER_KWH,
  MODE_TO_ENV,
} from '../constants';
import { computeActionImpact } from '../actionImpact';
import type { Profile, PlannedAction } from '../../../types';
import { MOCK_PROFILE, POINTS_24H } from './fixtures';

describe('Action impact receipts', () => {
  it('Household action (memberId: null) sums exposure avoided across all members with distinct age groups', () => {
    const multiMemberProfile: Profile = {
      ...MOCK_PROFILE,
      members: [
        { id: 'm_adult', name: 'Adult M', ageGroup: 'adult', sensitivities: [] },
        { id: 'm_child', name: 'Child M', ageGroup: 'child', sensitivities: ['child'] },
        { id: 'm_elderly', name: 'Elderly M', ageGroup: 'elderly', sensitivities: ['elderly'] },
      ],
    };

    const points100 = POINTS_24H.map((p) => ({ ...p, pm2_5: 100 }));
    const lookup = makePm25Lookup(points100);

    const householdAction: PlannedAction = {
      id: 'act_purifier_all',
      type: 'run_purifier',
      memberId: null,
      start: '10:00',
      end: '12:00',
      title: 'Run purifier for family',
      reason: 'Cleans air indoors',
      params: {},
      completed: false,
    };

    const res = computeActionImpact(householdAction, multiMemberProfile, lookup);
    expect(res.calculationBreakdown?.isHousehold).toBe(true);
    expect(res.calculationBreakdown?.memberBreakdown).toHaveLength(3);

    // Verify each member's avoided exposure is summed into the total
    const memberBreakdown = res.calculationBreakdown!.memberBreakdown!;
    const manualSum = memberBreakdown.reduce((acc, mb) => acc + (mb.avoidedUg ?? 0), 0);
    expect(res.exposureAvoidedUg).toBe(manualSum);

    // Verify individual members have correct ageGroup and non-null values
    expect(memberBreakdown.find((m) => m.memberId === 'm_child')?.ageGroup).toBe('child');
    expect(memberBreakdown.find((m) => m.memberId === 'm_adult')?.ageGroup).toBe('adult');
    expect(memberBreakdown.find((m) => m.memberId === 'm_elderly')?.ageGroup).toBe('elderly');
  });

  it('Purifier computes electricity CO2 cost in calculationBreakdown without showing a CO2 saved pill', () => {
    const points100 = POINTS_24H.map((p) => ({ ...p, pm2_5: 100 }));
    const lookup = makePm25Lookup(points100);

    const purifierAction: PlannedAction = {
      id: 'act_purifier_cost',
      type: 'run_purifier',
      memberId: null,
      start: '10:00',
      end: '13:00', // 3 hours
      title: 'Run purifier',
      reason: 'Air filtration',
      params: {},
      completed: false,
    };

    const res = computeActionImpact(purifierAction, MOCK_PROFILE, lookup);
    // co2SavedKg must be null (purifier consumes energy, does not save transport CO2)
    expect(res.co2SavedKg).toBeNull();

    // Calculation breakdown should record electrical CO2 cost
    // 3 hours * 45W = 135 Wh = 0.135 kWh. 0.135 * 0.7 kg/kWh = 0.0945 kg CO2 -> 0.09
    const expectedCost = Number((((PURIFIER_WATTS * 3) / 1000) * GRID_KG_CO2_PER_KWH).toFixed(2));
    expect(res.calculationBreakdown?.co2CostKg).toBe(expectedCost);
  });

  it('MODE_TO_ENV correctly maps modes and action calculationBreakdown contains full audit parameters', () => {
    expect(MODE_TO_ENV.two_wheeler).toBe('two_wheeler');
    expect(MODE_TO_ENV.auto_cng).toBe('auto_rickshaw');
    expect(MODE_TO_ENV.car_petrol).toBe('car_closed_recirc');
    expect(MODE_TO_ENV.metro).toBe('metro');

    const points100 = POINTS_24H.map((p) => ({ ...p, pm2_5: 100 }));
    const lookup = makePm25Lookup(points100);

    const commuteAction: PlannedAction = {
      id: 'act_commute_mode',
      type: 'change_commute_mode',
      memberId: 'm1',
      start: '08:30',
      end: '09:30',
      title: 'Take Metro Rail instead of driving',
      reason: 'Cuts transport emissions',
      params: {
        baselineMode: 'car_petrol',
        targetMode: 'metro',
        distanceKm: 18,
      },
      completed: false,
    };

    const resCar = computeActionImpact(commuteAction, MOCK_PROFILE, lookup);
    // Car to metro saves CO2 but has no exposure gain (F_env 0.3 -> 0.4), so exposureAvoidedUg is null
    expect(resCar.co2SavedKg).toBeGreaterThan(0);
    expect(resCar.exposureAvoidedUg).toBeNull();

    // Two-wheeler to metro saves both CO2 and substantial exposure (F_env 1.0 -> 0.4)
    const bikeAction: PlannedAction = {
      ...commuteAction,
      id: 'act_bike_metro',
      params: {
        baselineMode: 'two_wheeler',
        targetMode: 'metro',
        distanceKm: 18,
      },
    };
    const resBike = computeActionImpact(bikeAction, MOCK_PROFILE, lookup);
    expect(resBike.co2SavedKg).toBeGreaterThan(0);
    expect(resBike.exposureAvoidedUg).toBeGreaterThan(0);

    // Verify audit fields
    const cb = resCar.calculationBreakdown;
    expect(cb).toBeDefined();
    expect(cb?.distanceKm).toBe(18);
    expect(cb?.efBase).toBe(EMISSION_FACTORS.car_petrol);
    expect(cb?.efAlt).toBe(EMISSION_FACTORS.metro);
    expect(cb?.fEnvBase).toBe(ENV_FACTORS.car_closed_recirc); // 0.4
    expect(cb?.fEnvAlt).toBe(ENV_FACTORS.metro); // 0.5
    expect(cb?.hourlyPm25.length).toBeGreaterThan(0);
  });

  it('Member-specific action with unknown memberId returns null figures (no profile.members[0] fallback)', () => {
    const points100 = POINTS_24H.map((p) => ({ ...p, pm2_5: 100 }));
    const lookup = makePm25Lookup(points100);

    const invalidMemberAction: PlannedAction = {
      id: 'act_unknown_member',
      type: 'wear_mask',
      memberId: 'non_existent_member_999',
      start: '08:00',
      end: '09:00',
      title: 'Wear N95 mask',
      reason: 'Transit protection',
      params: { mask: 'n95', intensity: 'light' },
      completed: false,
    };

    const res = computeActionImpact(invalidMemberAction, MOCK_PROFILE, lookup);
    expect(res.exposureAvoidedUg).toBeNull();
    expect(res.co2SavedKg).toBeNull();
  });

  it('Ventilate action without worst window returns null receipt', () => {
    const points100 = POINTS_24H.map((p) => ({ ...p, pm2_5: 100 }));
    const lookup = makePm25Lookup(points100);

    const ventWithoutWorst: PlannedAction = {
      id: 'act_vent_no_worst',
      type: 'ventilate',
      memberId: null,
      start: '13:00',
      end: '15:00',
      title: 'Open windows',
      reason: 'Ventilation',
      params: {}, // No worstStart or worstEnd
      completed: false,
    };

    const res = computeActionImpact(ventWithoutWorst, MOCK_PROFILE, lookup);
    expect(res.exposureAvoidedUg).toBeNull();
    expect(res.co2SavedKg).toBeNull();
  });
});
