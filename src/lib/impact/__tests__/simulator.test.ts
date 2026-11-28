import { describe, it, expect } from 'vitest';
import { SIMULATOR_COMPARABLE_TOLERANCE_PCT } from '../constants';
import { computeSimulationScenario, buildSimulatorAction, simulatorActionId } from '../simulator';
import type { Profile } from '../../../types';
import { MOCK_PROFILE, POINTS_24H } from './fixtures';

describe('What-if simulator', () => {
  // Test C: Simulator result changes when forecast at selected hour changes
  it('changes simulator results when hourly forecast at selected hour changes', () => {
    // 08:30 slot: hour 8 and 9
    const pointsLow = POINTS_24H.map((p) => ({ ...p, pm2_5: 50 }));
    const pointsHigh = POINTS_24H.map((p) => ({ ...p, pm2_5: 300 }));

    const resLow = computeSimulationScenario(MOCK_PROFILE, pointsLow, {
      activity: 'exercise',
      timeSlot: '08:30',
      selectedMemberId: 'm1',
    });

    const resHigh = computeSimulationScenario(MOCK_PROFILE, pointsHigh, {
      activity: 'exercise',
      timeSlot: '08:30',
      selectedMemberId: 'm1',
    });

    expect(resLow.baseline.inhaledUg).not.toBeNull();
    expect(resHigh.baseline.inhaledUg).not.toBeNull();
    expect(resHigh.baseline.inhaledUg!).toBeGreaterThan(resLow.baseline.inhaledUg!);
    expect(resHigh.exposureAvoidedUg!).toBeGreaterThan(resLow.exposureAvoidedUg!);
  });

  // Test D: Exercise simulator uses equal intensity for baseline and alternative
  it('uses equal intensity for exercise simulator in baseline and alternative', () => {
    // Moderate intensity: IR = 1.6 m³/h for adult
    // Duration: 1 hour (08:30 - 09:30)
    // PM2.5 = 100 µg/m³
    // Baseline: outdoors (F_env = 1.0, F_mask = 1.0) -> inhaled = 100 * 1.0 * 1.0 * 1.6 * 1.0 = 160 µg
    // Alternative: profile hasPurifier = true -> indoors_closed_purifier (F_env = 0.2, F_mask = 1.0)
    // Alternative inhaled = 100 * 0.2 * 1.0 * 1.6 * 1.0 = 32 µg
    // Avoided = 160 - 32 = 128 µg
    // Percentage cut = (160 - 32) / 160 = 80%
    const points100 = POINTS_24H.map((p) => ({ ...p, pm2_5: 100 }));

    const resPurifier = computeSimulationScenario(
      { ...MOCK_PROFILE, hasPurifier: true },
      points100,
      {
        activity: 'exercise',
        timeSlot: '08:30',
        selectedMemberId: 'm1',
      },
    );

    expect(resPurifier.baseline.inhaledUg).toBe(160);
    expect(resPurifier.alternative.inhaledUg).toBe(32);
    expect(resPurifier.exposureAvoidedUg).toBe(128);
    expect(resPurifier.percentageCut).toBe(80);
    expect(resPurifier.verdict).toContain('~80%');
  });

  // Test E: Ventilation without purifier uses indoors_closed (penetration 0.5)
  it('ventilation without purifier uses indoors_closed instead of purifier', () => {
    // Adult rest: IR = 0.3 m³/h
    // Duration: 1 hour (08:30 - 09:30)
    // PM2.5 = 100 µg/m³
    // Baseline: indoors_open (F_env = 0.9) -> 100 * 0.9 * 0.3 = 27 µg
    // Without purifier: altEnv = indoors_closed (F_env = 0.5) -> 100 * 0.5 * 0.3 = 15 µg
    // Avoided = 27 - 15 = 12 µg
    const points100 = POINTS_24H.map((p) => ({ ...p, pm2_5: 100 }));

    const resNoPurifier = computeSimulationScenario(
      { ...MOCK_PROFILE, hasPurifier: false },
      points100,
      {
        activity: 'ventilation',
        timeSlot: '08:30',
        selectedMemberId: 'm1',
      },
    );

    expect(resNoPurifier.baseline.inhaledUg).toBe(27);
    expect(resNoPurifier.alternative.inhaledUg).toBe(15);
    expect(resNoPurifier.exposureAvoidedUg).toBe(12);
    expect(resNoPurifier.alternative.title).toBe('Sealed Room with Windows Closed');
  });

  // Test F: Missing forecast hour in simulator yields null figures and no percentage in verdict
  it('returns null figures and plain copy verdict when forecast hour is missing', () => {
    const pointsMissing = POINTS_24H.map((p, idx) => {
      if (idx === 8 || idx === 9) return { ...p, pm2_5: null };
      return p;
    });

    const res = computeSimulationScenario(MOCK_PROFILE, pointsMissing, {
      activity: 'commute',
      timeSlot: '08:30',
      selectedMemberId: 'm1',
    });

    expect(res.baseline.inhaledUg).toBeNull();
    expect(res.alternative.inhaledUg).toBeNull();
    expect(res.exposureAvoidedUg).toBeNull();
    expect(res.percentageCut).toBeNull();
    // Verdict must NOT contain any "%" or "µg"
    expect(res.verdict).not.toContain('%');
    expect(res.verdict).not.toContain('µg');
  });

  it('accurately states higher, lower, and comparable exposure in commute simulator verdict', () => {
    // 1. Higher exposure: car_petrol (F_env = 0.4) to metro (F_env = 0.5)
    // Metro has higher in-cabin particulate penetration than a closed car with recirc (+25%)
    const profileCar: Profile = {
      ...MOCK_PROFILE,
      commute: { ...MOCK_PROFILE.commute, mode: 'car_petrol', distanceKm: 15 },
    };
    const simCar = computeSimulationScenario(profileCar, POINTS_24H, {
      activity: 'commute',
      timeSlot: '08:30',
      selectedMemberId: 'm1',
    });
    expect(simCar.verdict).toContain('results in about 25% more PM2.5 exposure (computed)');
    expect(simCar.verdict).toContain('prevents 2.1 kg of tailpipe CO₂ emissions');

    // 2. Lower exposure: two_wheeler (F_env = 1.0) to metro (F_env = 0.5)
    // Metro cuts exposure by 50% compared to open two-wheeler
    const profileBike: Profile = {
      ...MOCK_PROFILE,
      commute: { ...MOCK_PROFILE.commute, mode: 'two_wheeler', distanceKm: 15 },
    };
    const simBike = computeSimulationScenario(profileBike, POINTS_24H, {
      activity: 'commute',
      timeSlot: '08:30',
      selectedMemberId: 'm1',
    });
    expect(simBike.verdict).toContain("cuts Arjun's inhaled particulate exposure by ~50%");
    expect(simBike.verdict).toContain('prevents 0.2 kg of tailpipe CO₂ emissions');

    // 3. Comparable exposure: baseline mode with identical or within 5% F_env
    const profileMetro: Profile = {
      ...MOCK_PROFILE,
      commute: { ...MOCK_PROFILE.commute, mode: 'metro', distanceKm: 15 },
    };
    const simMetro = computeSimulationScenario(profileMetro, POINTS_24H, {
      activity: 'commute',
      timeSlot: '08:30',
      selectedMemberId: 'm1',
    });
    expect(simMetro.verdict).toContain(
      `comparable particulate exposure (within ${SIMULATOR_COMPARABLE_TOLERANCE_PCT}%)`,
    );
  });
});

describe('buildSimulatorAction', () => {
  const run = (activity: 'commute' | 'exercise' | 'ventilation', profile = MOCK_PROFILE) => {
    const selections = { activity, timeSlot: '08:30', selectedMemberId: 'm1' };
    const result = computeSimulationScenario(profile, POINTS_24H, selections);
    return { result, action: buildSimulatorAction(profile, selections, result) };
  };

  it('turns a commute scenario into a commute-mode change over the simulated window', () => {
    const { result, action } = run('commute');

    expect(action).toMatchObject({
      id: 'sim_commute_0830_m1',
      type: 'change_commute_mode',
      memberId: 'm1',
      start: result.startTime,
      end: result.endTime,
      params: { baselineMode: 'car_petrol', targetMode: 'metro' },
    });
  });

  it('turns an exercise scenario into moving the workout indoors', () => {
    expect(run('exercise').action).toMatchObject({
      type: 'move_activity_indoors',
      start: '08:30',
      end: '09:30',
    });
  });

  it('uses the purifier action only when the household has one', () => {
    expect(run('ventilation').action?.type).toBe('run_purifier');
    expect(run('ventilation', { ...MOCK_PROFILE, hasPurifier: false }).action?.type).toBe(
      'keep_closed',
    );
  });

  it('returns null when the scenario has no time window', () => {
    const noDistance = { ...MOCK_PROFILE, commute: { ...MOCK_PROFILE.commute, distanceKm: 0 } };

    expect(run('commute', noDistance).action).toBeNull();
  });

  it('gives the same scenario the same id', () => {
    const sel = { activity: 'exercise' as const, timeSlot: '14:00', selectedMemberId: 'm1' };
    expect(simulatorActionId(sel)).toBe(simulatorActionId({ ...sel }));
    expect(simulatorActionId(sel)).not.toBe(simulatorActionId({ ...sel, timeSlot: '18:00' }));
  });
});
