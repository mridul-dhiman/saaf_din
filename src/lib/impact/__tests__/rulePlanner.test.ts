import { describe, it, expect } from 'vitest';
import { generateRuleBasedPlan, intervalsOverlap } from '../rulePlanner';
import type { DayWindowsResult } from '../../aqi';
import type { Profile } from '../../../types';
import { MOCK_PROFILE, POINTS_24H } from './fixtures';

describe('Rule-based planner', () => {
  it('Rule-based plan actions all have completed: false, follow forecast windows, and contain no member overlaps', () => {
    const profileWithRoutine: Profile = {
      ...MOCK_PROFILE,
      members: [
        {
          id: 'm1',
          name: 'Arjun',
          ageGroup: 'adult',
          sensitivities: [],
          routine: {
            label: 'Evening Jog',
            start: '18:30',
            end: '19:15',
            outdoors: true,
            intensity: 'vigorous',
          },
        },
      ],
    };

    const mockWindows: DayWindowsResult = {
      canVentilateToday: true,
      bestWindow: {
        startHour: 13,
        endHour: 16,
        startTime: '13:00',
        endTime: '16:00',
        meanPm25: 45,
        durationHours: 3,
        isVentilationRecommended: true,
      },
      worstWindow: {
        startHour: 8,
        endHour: 10,
        startTime: '08:00',
        endTime: '10:00',
        meanPm25: 310,
        durationHours: 2,
        isVentilationRecommended: false,
      },
      advisory: 'Optimal ventilation between 13:00 and 16:00.',
    };

    const actions = generateRuleBasedPlan(profileWithRoutine, POINTS_24H, mockWindows);

    // Rule: Every single action must have completed: false
    for (const act of actions) {
      expect(act.completed).toBe(false);
    }

    // Rule: Ventilate action uses bestWindow times
    const ventAct = actions.find((a) => a.type === 'ventilate');
    expect(ventAct).toBeDefined();
    expect(ventAct?.start).toBe('13:00');
    expect(ventAct?.end).toBe('16:00');

    // Rule: Peak filtration uses worstWindow times
    const purifierAct = actions.find((a) => a.type === 'run_purifier');
    expect(purifierAct).toBeDefined();
    expect(purifierAct?.start).toBe('08:00');
    expect(purifierAct?.end).toBe('10:00');

    // Rule: Routine action uses profile routine times
    const routineAct = actions.find((a) => a.type === 'move_activity_indoors');
    expect(routineAct).toBeDefined();
    expect(routineAct?.start).toBe('18:30');
    expect(routineAct?.end).toBe('19:15');

    // Rule: De-duplication - Never emit overlapping actions for the same member
    const memberActions = actions.filter((a) => a.memberId === 'm1');
    for (let i = 0; i < memberActions.length; i++) {
      for (let j = i + 1; j < memberActions.length; j++) {
        const a1 = memberActions[i];
        const a2 = memberActions[j];
        const overlaps = intervalsOverlap(a1.start, a1.end, a2.start, a2.end);
        expect(overlaps).toBe(false);
      }
    }

    // Rule: Plain language only (no technical jargon)
    const bannedTokens = [
      'ground ozone spike',
      'deep lung penetration',
      'cardiovascular baseline',
      'ultra-fine oil aerosols',
      'soot',
      'inversion',
    ];
    for (const act of actions) {
      for (const token of bannedTokens) {
        expect(act.reason.toLowerCase()).not.toContain(token.toLowerCase());
        expect(act.title.toLowerCase()).not.toContain(token.toLowerCase());
      }
    }
  });

  it('Kitchen exhaust emits timed action when cookingTimes is set, or untimed action without receipt when empty', () => {
    // 1. Profile with cookingTimes
    const profileWithCooking: Profile = {
      ...MOCK_PROFILE,
      hasExhaust: true,
      cookingTimes: [{ start: '20:00', end: '21:00' }],
    };
    const mockWindows: DayWindowsResult = {
      canVentilateToday: false,
      bestWindow: null,
      worstWindow: null,
      advisory: '',
    };

    const planWithCooking = generateRuleBasedPlan(profileWithCooking, POINTS_24H, mockWindows);
    const exhaustWithCooking = planWithCooking.find((a) => a.type === 'use_exhaust_while_cooking');
    expect(exhaustWithCooking).toBeDefined();
    expect(exhaustWithCooking?.start).toBe('20:00');
    expect(exhaustWithCooking?.end).toBe('21:00');

    // 2. Profile without cookingTimes
    const profileWithoutCooking: Profile = {
      ...MOCK_PROFILE,
      hasExhaust: true,
      cookingTimes: undefined,
    };

    const planWithoutCooking = generateRuleBasedPlan(
      profileWithoutCooking,
      POINTS_24H,
      mockWindows,
    );
    const exhaustWithoutCooking = planWithoutCooking.find(
      (a) => a.type === 'use_exhaust_while_cooking',
    );
    expect(exhaustWithoutCooking).toBeDefined();
    expect(exhaustWithoutCooking?.start).toBe('');
    expect(exhaustWithoutCooking?.end).toBe('');
    expect(exhaustWithoutCooking?.impact.exposureAvoidedUg).toBeNull();
  });

  it('never schedules contradictory window actions, with or without a purifier or a safe window', () => {
    const windowsFor = (canVentilateToday: boolean) => ({
      bestWindow: {
        startHour: 13,
        endHour: 16,
        startTime: '13:00',
        endTime: '16:00',
        durationHours: 3,
        meanPm25: 60,
        isVentilationRecommended: true,
      },
      worstWindow: {
        startHour: 7,
        endHour: 10,
        startTime: '07:00',
        endTime: '10:00',
        durationHours: 3,
        meanPm25: 210,
        isVentilationRecommended: false,
      },
      canVentilateToday,
      advisory: '',
    });
    for (const hasPurifier of [true, false]) {
      for (const canVentilate of [true, false]) {
        const windows = windowsFor(canVentilate);
        const plan = generateRuleBasedPlan({ ...MOCK_PROFILE, hasPurifier }, POINTS_24H, windows);
        const opens = plan.filter((a) => a.type === 'ventilate');
        const closes = plan.filter((a) => a.type === 'keep_closed' || a.type === 'run_purifier');
        if (!canVentilate) expect(opens).toHaveLength(0);
        for (const o of opens) {
          for (const c of closes)
            expect(intervalsOverlap(o.start, o.end, c.start, c.end)).toBe(false);
        }
        expect([...opens, ...closes].every((a) => a.memberId === null)).toBe(true);
      }
    }
  });
});
