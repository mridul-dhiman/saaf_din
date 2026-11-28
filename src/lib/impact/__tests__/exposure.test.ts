import { describe, it, expect } from 'vitest';
import { calcInhaledUg, calcExposureAvoided, getTimeSlices, makePm25Lookup } from '../exposure';
import { MASK_FACTORS } from '../constants';
import { computeActionImpact } from '../actionImpact';
import type { PlannedAction } from '../../../types';
import { MOCK_PROFILE } from './fixtures';

describe('Exposure (inhaled dose, time slices, missing hours)', () => {
  // Test 1: Zero duration returns zero
  it('1. Zero duration returns zero', () => {
    const slices = getTimeSlices('08:00', '08:00');
    expect(slices).toHaveLength(0);

    const inhaled = calcInhaledUg(slices, () => 150, {
      ageGroup: 'adult',
      intensity: 'rest',
      env: 'outdoors',
    });
    expect(inhaled).toBe(0);
  });

  // Test 2: Identical baseline and alternative return no receipt (null), not 0
  it('2. Identical baseline and alternative return no receipt (null), not 0', () => {
    const inhaledBaseline = 50;
    const inhaledAlternative = 50;
    const exposureAvoided = calcExposureAvoided(inhaledBaseline, inhaledAlternative);
    expect(exposureAvoided).toBeNull();

    // Less than 1 µg avoided also returns null
    expect(calcExposureAvoided(50.5, 50.0)).toBeNull();
  });

  // Test 3: A masked hour outdoors inhales F_mask times the unmasked hour
  it('3. A masked hour outdoors inhales F_mask times the unmasked hour', () => {
    const slices = getTimeSlices('08:00', '09:00');
    expect(slices).toHaveLength(1);
    expect(slices[0].fraction).toBe(1.0);

    const hourlyPm25 = () => 100; // 100 µg/m³
    const unmasked = calcInhaledUg(slices, hourlyPm25, {
      ageGroup: 'adult',
      intensity: 'light',
      env: 'outdoors',
      mask: 'none',
    });

    const maskedN95 = calcInhaledUg(slices, hourlyPm25, {
      ageGroup: 'adult',
      intensity: 'light',
      env: 'outdoors',
      mask: 'n95',
    });

    expect(unmasked).not.toBeNull();
    expect(unmasked!).toBeGreaterThan(0);
    // N95 factor is 0.3
    expect(MASK_FACTORS.n95).toBe(0.3);
    expect(maskedN95).not.toBeNull();
    expect(maskedN95!).toBeCloseTo(unmasked! * 0.3, 5);
  });

  // Test 4: A period crossing an hour boundary weights each hour's concentration by the fraction spent in it
  it('4. A period crossing an hour boundary weights each hour by the fraction spent in it', () => {
    // 07:30 to 09:15 ->
    // 7:30 - 8:00 (0.5 hr) at hour 7
    // 8:00 - 9:00 (1.0 hr) at hour 8
    // 9:00 - 9:15 (0.25 hr) at hour 9
    const slices = getTimeSlices('07:30', '09:15');
    expect(slices).toEqual([
      { hour: 7, fraction: 0.5 },
      { hour: 8, fraction: 1.0 },
      { hour: 9, fraction: 0.25 },
    ]);

    // Suppose PM2.5 is: hour 7 = 100, hour 8 = 200, hour 9 = 40
    const pmLookup: Record<number, number> = { 7: 100, 8: 200, 9: 40 };
    // Adult rest: IR = 0.3 m³/h, outdoors: F_env = 1.0, mask: 1.0
    // Expected inhaled = (100 * 0.5 + 200 * 1.0 + 40 * 0.25) * 1.0 * 1.0 * 0.3
    //                  = (50 + 200 + 10) * 0.3 = 260 * 0.3 = 78 µg
    const inhaled = calcInhaledUg(slices, (h) => pmLookup[h] ?? 0, {
      ageGroup: 'adult',
      intensity: 'rest',
      env: 'outdoors',
    });
    expect(inhaled).toBeCloseTo(78.0, 5);
  });

  // Test 8: Missing forecast hour gives a null receipt
  it('8. Missing forecast hour gives a null receipt', () => {
    const points = [
      { hour: 7, pm2_5: 100 },
      { hour: 8, pm2_5: null }, // Missing hour!
      { hour: 9, pm2_5: 80 },
    ];
    const lookup = makePm25Lookup(points);

    // Slice crossing into hour 8
    const slices = getTimeSlices('07:30', '08:30');
    const inhaled = calcInhaledUg(slices, lookup, {
      ageGroup: 'adult',
      intensity: 'light',
      env: 'outdoors',
    });
    // Must be null because hour 8 is null
    expect(inhaled).toBeNull();

    const exposureAvoided = calcExposureAvoided(inhaled, 50);
    expect(exposureAvoided).toBeNull();

    const action: PlannedAction = {
      id: 'act_test_missing_hour',
      type: 'wear_mask',
      memberId: 'm1',
      start: '07:30',
      end: '08:30',
      title: 'Wear N95 Mask',
      reason: 'Protection during commute',
      params: { mask: 'n95' },
    };

    const impact = computeActionImpact(action, MOCK_PROFILE, lookup);
    expect(impact.exposureAvoidedUg).toBeNull();
  });
});
