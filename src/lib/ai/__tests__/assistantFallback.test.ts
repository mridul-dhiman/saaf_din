import { describe, it, expect } from 'vitest';
import {
  detectTopic,
  fallbackReply,
  suggestedQuestions,
  welcomeMessage,
  withImpact,
} from '../assistantFallback';
import { containsQuantity } from '../containsQuantity';
import type { Profile, HourlyForecastPoint } from '../../../types';
import type { DayWindowsResult } from '../../aqi';

const PROFILE: Profile = {
  location: { name: 'Delhi', lat: 28.61, lon: 77.23 },
  members: [
    { id: 'a', name: 'Aarav', ageGroup: 'child', sensitivities: [] },
    { id: 'd', name: 'Dadi', ageGroup: 'elderly', sensitivities: [] },
  ],
  commute: { mode: 'car_petrol', distanceKm: 12, departs: '08:30', returns: '18:00' },
  cookingFuel: 'lpg',
  hasExhaust: false,
  hasPurifier: true,
  language: 'en',
};
const HI: Profile = { ...PROFILE, language: 'hi' };
const WINDOWS: DayWindowsResult = {
  bestWindow: {
    startHour: 13,
    endHour: 16,
    startTime: '13:00',
    endTime: '16:00',
    durationHours: 3,
    meanPm25: 60,
    isVentilationRecommended: true,
  },
  worstWindow: null,
  canVentilateToday: true,
  advisory: '',
};

describe('Assistant fallback', () => {
  it('detects the topic in English and Hindi', () => {
    expect(detectTopic('When should I open the WINDOW?')).toBe('ventilation');
    expect(detectTopic('क्या मास्क पहनें?')).toBe('mask');
    expect(detectTopic('Is the metro better?')).toBe('commute');
    expect(detectTopic('Hello')).toBe('general');
  });

  it("names the household's own child and elder in the starter questions", () => {
    const qs = suggestedQuestions(PROFILE);
    expect(qs).toContain('Should Aarav wear an N95 mask to school?');
    expect(qs).toContain('Is it safe for Dadi to walk outside today?');
    expect(suggestedQuestions({ ...PROFILE, members: [] })).toContain(
      'When should I wear an N95 mask outdoors?',
    );
  });

  it('answers ventilation questions with the computed best window', () => {
    expect(fallbackReply('best window?', PROFILE, 180, WINDOWS)).toBe(
      'Today in Delhi, current US AQI is around 180. The safest ventilation window is between 13:00 and 16:00.',
    );
  });

  it('says to keep windows sealed when there is no safe window, and omits a missing AQI', () => {
    const reply = fallbackReply('window', PROFILE, null, { ...WINDOWS, canVentilateToday: false });
    expect(reply).toBe(
      'Today in Delhi: Outdoor air quality remains heavily polluted, so it is safer to keep windows sealed.',
    );
  });

  it('replies in Hindi for a Hindi profile', () => {
    expect(welcomeMessage(HI)).toMatch(/^नमस्ते/);
    expect(fallbackReply('मेट्रो?', HI, 180, WINDOWS)).toContain('मेट्रो');
  });

  it('never adds numbers beyond the forecast values it is given', () => {
    for (const q of ['window', 'mask', 'metro', 'anything']) {
      const reply = fallbackReply(q, PROFILE, 180, WINDOWS);
      expect(containsQuantity(reply, [180, '13:00', '16:00'])).toBe(false);
    }
  });

  it('attaches a receipt computed by the impact model to a recommended action', () => {
    const points: HourlyForecastPoint[] = Array.from({ length: 24 }, (_, h) => ({
      time: `2026-11-29T${String(h).padStart(2, '0')}:00`,
      hour: h,
      pm2_5: 150,
      pm10: 200,
      us_aqi: 200,
      temperature_2m: 20,
      relative_humidity_2m: 50,
      wind_speed_10m: 5,
    }));
    const action = withImpact(
      {
        type: 'run_purifier',
        title: 'Run the purifier',
        start: '18:00',
        end: '21:00',
        memberId: null,
      },
      'chat_rec_1',
      PROFILE,
      points,
    );
    expect(action.id).toBe('chat_rec_1');
    expect(action.impact.exposureAvoidedUg).toBeGreaterThan(0);
    expect(withImpact({ ...action }, 'x', PROFILE, null).impact.exposureAvoidedUg).toBeNull();
  });
});
