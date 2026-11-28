import { describe, it, expect } from 'vitest';
import { scoreAndFilterSwaps } from '../swaps';
import { computeSimulationScenario } from '../simulator';
import type { Profile } from '../../../types';
import { MOCK_PROFILE, POINTS_24H } from './fixtures';

describe('Habit swap scoring', () => {
  // Test A: Swap filtering based on profile
  it('filters swaps according to user profile conditions', () => {
    // 1. Profile with child member and LPG cooking and car commute and outdoor routine
    const profileWithChild: Profile = {
      ...MOCK_PROFILE,
      members: [
        {
          id: 'm1',
          name: 'Arjun',
          ageGroup: 'adult',
          sensitivities: [],
          routine: {
            label: 'Morning run',
            start: '06:00',
            end: '07:00',
            outdoors: true,
            intensity: 'moderate',
          },
        },
        { id: 'm2', name: 'Aarav', ageGroup: 'child', sensitivities: ['asthma'] },
      ],
      cookingFuel: 'lpg',
      commute: { ...MOCK_PROFILE.commute, mode: 'car_petrol' },
    };

    const swaps1 = scoreAndFilterSwaps(profileWithChild, POINTS_24H);
    const ids1 = swaps1.map((s) => s.id);
    expect(ids1).toContain('swap_school_run');
    expect(ids1).toContain('swap_office_commute');
    expect(ids1).toContain('swap_home_cooking');
    expect(ids1).toContain('swap_fitness_workout');

    // School run has no figures until Phase 5 onboarding captures school run times
    const schoolSwap = swaps1.find((s) => s.id === 'swap_school_run');
    expect(schoolSwap?.exposureAvoidedUg).toBeNull();
    expect(schoolSwap?.co2SavedKg).toBeNull();
    expect(schoolSwap?.cigarettesAvoided).toBeNull();
    expect(schoolSwap?.specialBenefit).toBe(
      'Shields developing lungs from direct roadside tailpipe emissions',
    );

    // 2. Profile without child: no school run swap
    const profileNoChild: Profile = {
      ...profileWithChild,
      members: [
        {
          id: 'm1',
          name: 'Arjun',
          ageGroup: 'adult',
          sensitivities: [],
          routine: {
            label: 'Morning run',
            start: '06:00',
            end: '07:00',
            outdoors: true,
            intensity: 'moderate',
          },
        },
      ],
    };
    const swapsNoChild = scoreAndFilterSwaps(profileNoChild, POINTS_24H);
    expect(swapsNoChild.map((s) => s.id)).not.toContain('swap_school_run');

    // 3. Profile who commutes by metro: no metro swap
    const profileMetro: Profile = {
      ...profileWithChild,
      commute: { ...profileWithChild.commute, mode: 'metro' },
    };
    const swapsMetro = scoreAndFilterSwaps(profileMetro, POINTS_24H);
    expect(swapsMetro.map((s) => s.id)).not.toContain('swap_office_commute');

    // 4. Profile with induction cooking: no cooking swap
    const profileInduction: Profile = {
      ...profileWithChild,
      cookingFuel: 'induction',
    };
    const swapsInduction = scoreAndFilterSwaps(profileInduction, POINTS_24H);
    expect(swapsInduction.map((s) => s.id)).not.toContain('swap_home_cooking');

    // 5. Profile with no outdoor routine: no fitness swap
    const profileNoOutdoor: Profile = {
      ...profileWithChild,
      members: [
        {
          id: 'm1',
          name: 'Arjun',
          ageGroup: 'adult',
          sensitivities: [],
          routine: {
            label: 'Gym indoor',
            start: '06:00',
            end: '07:00',
            outdoors: false,
            intensity: 'moderate',
          },
        },
      ],
    };
    const swapsNoOutdoor = scoreAndFilterSwaps(profileNoOutdoor, POINTS_24H);
    expect(swapsNoOutdoor.map((s) => s.id)).not.toContain('swap_fitness_workout');
  });

  // Test B: Swap with missing forecast hour returns null figures
  it('returns null figures for a swap when forecast for its hours is missing or distance is zero', () => {
    // Office commute departs 08:30, returns 18:00
    // Missing hour 8 and 9
    const pointsMissing = POINTS_24H.map((p, idx) => {
      if (idx === 8 || idx === 9) return { ...p, pm2_5: null };
      return p;
    });

    const swaps = scoreAndFilterSwaps(MOCK_PROFILE, pointsMissing);
    const commuteSwap = swaps.find((s) => s.id === 'swap_office_commute');
    expect(commuteSwap).toBeDefined();
    expect(commuteSwap?.exposureAvoidedUg).toBeNull();
    expect(commuteSwap?.cigarettesAvoided).toBeNull();

    // Zero distance commute gives null figures
    const profileZeroDistance: Profile = {
      ...MOCK_PROFILE,
      commute: { ...MOCK_PROFILE.commute, distanceKm: 0 },
    };
    const swapsZero = scoreAndFilterSwaps(profileZeroDistance, POINTS_24H);
    const commuteZero = swapsZero.find((s) => s.id === 'swap_office_commute');
    expect(commuteZero?.exposureAvoidedUg).toBeNull();
    expect(commuteZero?.co2SavedKg).toBeNull();
    expect(commuteZero?.cigarettesAvoided).toBeNull();

    // In simulator, zero distance also returns null figures
    const simZero = computeSimulationScenario(profileZeroDistance, POINTS_24H, {
      activity: 'commute',
      timeSlot: '08:30',
      selectedMemberId: 'm1',
    });
    expect(simZero.durationLabel).toBe('Commute distance not specified');
    expect(simZero.baseline.inhaledUg).toBeNull();
    expect(simZero.baseline.co2Kg).toBeNull();
    expect(simZero.exposureAvoidedUg).toBeNull();
  });
});
