import { describe, it, expect, vi } from 'vitest';
import type { Profile } from '../../types';
import type { DayWindowsResult } from '../../lib/aqi';

vi.mock('firebase/ai', () => {
  const passthrough = (x: unknown) => x;
  return {
    Schema: {
      object: passthrough,
      array: passthrough,
      string: () => ({}),
      number: () => ({}),
      enumString: passthrough,
    },
  };
});

const prompts = await import('../geminiPrompts');

const PROFILE: Profile = {
  location: { name: 'Delhi', lat: 28.6, lon: 77.2 },
  members: [{ id: 'm1', name: 'Arjun', ageGroup: 'adult', sensitivities: [] }],
  commute: { mode: 'metro', distanceKm: 10, departs: '08:30', returns: '18:00' },
  cookingFuel: 'png',
  hasExhaust: true,
  hasPurifier: true,
  language: 'hi',
};
const window = (start: string, end: string, mean: number) => ({
  startHour: 0,
  endHour: 0,
  startTime: start,
  endTime: end,
  durationHours: 2,
  meanPm25: mean,
  isVentilationRecommended: true,
});
const WINDOWS: DayWindowsResult = {
  bestWindow: window('13:00', '15:00', 61.4),
  worstWindow: window('07:00', '09:00', 210.6),
  canVentilateToday: true,
  advisory: '',
};

describe('geminiPrompts', () => {
  it("asks for the household's language", () => {
    expect(prompts.planSystemInstruction(PROFILE)).toContain('preferred language is Hindi');
    expect(prompts.assistantSystemInstruction({ ...PROFILE, language: 'en' })).toContain(
      'Respond in English',
    );
  });

  it('adds a correction notice only on a retry', () => {
    const first = JSON.parse(prompts.planRequest(PROFILE, [], WINDOWS, [], ''));
    const retry = JSON.parse(prompts.planRequest(PROFILE, [], WINDOWS, [], 'bad title'));
    expect(first.validationCorrectionNotice).toBeUndefined();
    expect(retry.validationCorrectionNotice).toContain('bad title');
    expect(prompts.roomScanRequest('abc', '')[1]).not.toContain('Correction');
    expect(prompts.roomScanRequest('abc', 'numbers')[1]).toContain('Correction note: numbers');
  });

  it('lets the Assistant quote only forecast values', () => {
    const forecast = {
      updatedAt: '',
      source: '',
      points: [
        {
          time: '',
          hour: 8,
          pm2_5: 180,
          pm10: 220,
          us_aqi: 260,
          temperature_2m: 20,
          relative_humidity_2m: 50,
          wind_speed_10m: 4,
        },
      ],
    };
    expect(prompts.allowedForecastValues(forecast, WINDOWS)).toEqual([
      260,
      180,
      '13:00',
      '15:00',
      61,
      '07:00',
      '09:00',
      211,
    ]);
    expect(
      prompts.allowedForecastValues(null, { ...WINDOWS, bestWindow: null, worstWindow: null }),
    ).toEqual([]);
  });
});
