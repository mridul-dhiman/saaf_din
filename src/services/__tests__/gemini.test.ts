// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Profile, HourlyForecastPoint, HourlyForecast } from '../../types';
import type { DayWindowsResult } from '../../lib/aqi';

// --- Firebase AI Logic mock --------------------------------------------------
// Each test queues the raw text (or error) the model returns for successive calls.
const generateContent = vi.fn();

vi.mock('firebase/ai', () => {
  const passthrough = (x: unknown) => x;
  return {
    getAI: vi.fn(() => ({})),
    getGenerativeModel: vi.fn(() => ({ generateContent })),
    GoogleAIBackend: vi.fn(),
    Schema: {
      object: passthrough,
      array: passthrough,
      string: () => ({}),
      number: () => ({}),
      enumString: passthrough,
    },
  };
});

vi.mock('../firebase', () => ({ app: {} }));

const { generatePlan, analyseRoom, askAssistant, GEMINI_MODEL } = await import('../gemini');

function modelReturns(payload: unknown) {
  generateContent.mockResolvedValueOnce({
    response: { text: () => (typeof payload === 'string' ? payload : JSON.stringify(payload)) },
  });
}

// --- Fixtures ----------------------------------------------------------------
const PROFILE: Profile = {
  location: { name: 'Delhi', lat: 28.61, lon: 77.23 },
  members: [
    { id: 'm1', name: 'Arjun', ageGroup: 'adult', sensitivities: [] },
    { id: 'm2', name: 'Aarav', ageGroup: 'child', sensitivities: ['asthma'] },
  ],
  commute: { mode: 'car_petrol', distanceKm: 18, departs: '08:30', returns: '18:00' },
  cookingFuel: 'png',
  hasExhaust: true,
  hasPurifier: true,
  language: 'en',
};

const POINTS: HourlyForecastPoint[] = Array.from({ length: 24 }, (_, h) => ({
  time: `2026-11-29T${String(h).padStart(2, '0')}:00`,
  hour: h,
  pm2_5: h >= 13 && h < 16 ? 60 : 180,
  pm10: 220,
  us_aqi: 200,
  temperature_2m: 22,
  relative_humidity_2m: 55,
  wind_speed_10m: 6,
}));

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
  worstWindow: {
    startHour: 7,
    endHour: 10,
    startTime: '07:00',
    endTime: '10:00',
    durationHours: 3,
    meanPm25: 180,
    isVentilationRecommended: false,
  },
  canVentilateToday: true,
  advisory: '',
};

const VALID_PLAN = [
  {
    type: 'ventilate',
    start: '13:00',
    end: '15:00',
    title: 'Open windows in the afternoon',
    reason: 'Outdoor air is cleanest in the early afternoon.',
    params: { worstStart: '07:00', worstEnd: '10:00' },
  },
  {
    type: 'wear_mask',
    memberId: 'm1',
    start: '08:30',
    end: '09:30',
    title: 'Wear an N95 on the commute',
    reason: 'Morning traffic pushes particle levels up.',
    params: { mask: 'n95', intensity: 'light' },
  },
];

beforeEach(() => {
  generateContent.mockReset();
  localStorage.clear();
});

describe('gemini service', () => {
  it('pins the Flash Lite model used for every call', () => {
    expect(GEMINI_MODEL).toBe('gemini-3.5-flash-lite');
  });
});

describe('generatePlan', () => {
  it('returns validated Gemini actions with impact computed by the impact model, not the model', async () => {
    modelReturns(VALID_PLAN);

    const plan = await generatePlan(PROFILE, POINTS, WINDOWS);

    expect(plan.source).toBe('gemini');
    expect(plan.actions).toHaveLength(2);
    const ventilate = plan.actions.find((a) => a.type === 'ventilate');
    expect(ventilate?.impact.exposureAvoidedUg).toBeGreaterThan(0);
  });

  it('serves a same-day cached plan without calling Gemini again', async () => {
    modelReturns(VALID_PLAN);
    await generatePlan(PROFILE, POINTS, WINDOWS);

    const second = await generatePlan(PROFILE, POINTS, WINDOWS);

    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(second.source).toBe('gemini');
  });

  it('retries once with the validation error as a hint when the first plan invents numbers', async () => {
    modelReturns([{ ...VALID_PLAN[0], title: 'Ventilate for 45 minutes' }, VALID_PLAN[1]]);
    modelReturns(VALID_PLAN);

    const plan = await generatePlan(PROFILE, POINTS, WINDOWS);

    expect(generateContent).toHaveBeenCalledTimes(2);
    const retryPrompt = JSON.parse(generateContent.mock.calls[1][0] as string);
    expect(retryPrompt.validationCorrectionNotice).toMatch(/forbidden numeric/);
    expect(plan.source).toBe('gemini');
  });

  it('falls back to the rule-based plan after two invalid responses', async () => {
    modelReturns('not json');
    modelReturns([{ type: 'teleport' }]);

    const plan = await generatePlan(PROFILE, POINTS, WINDOWS);

    expect(plan.source).toBe('rules');
    expect(plan.actions.length).toBeGreaterThan(0);
  });

  it('rejects a plan that opens windows while the purifier runs, retrying with the reason', async () => {
    const contradictory = [
      VALID_PLAN[0],
      {
        type: 'run_purifier',
        start: '14:00',
        end: '16:00',
        title: 'Run the purifier',
        reason: 'Cleans indoor air.',
      },
    ];
    modelReturns(contradictory);
    modelReturns(contradictory);

    const plan = await generatePlan(PROFILE, POINTS, WINDOWS);

    const retryPrompt = JSON.parse(generateContent.mock.calls[1][0] as string);
    expect(retryPrompt.validationCorrectionNotice).toMatch(/Contradictory window actions/);
    expect(plan.source).toBe('rules');
  });

  it('rejects ventilation during the forecast worst window', async () => {
    modelReturns([{ ...VALID_PLAN[0], start: '08:00', end: '09:00' }, VALID_PLAN[1]]);
    modelReturns(VALID_PLAN);

    const plan = await generatePlan(PROFILE, POINTS, WINDOWS);

    const retryPrompt = JSON.parse(generateContent.mock.calls[1][0] as string);
    expect(retryPrompt.validationCorrectionNotice).toMatch(/worst pollution window/);
    expect(plan.source).toBe('gemini');
  });

  it('does not retry on a quota error, which would only spend another request', async () => {
    generateContent.mockRejectedValueOnce(new Error('[429 Too Many Requests] quota exceeded'));

    const plan = await generatePlan(PROFILE, POINTS, WINDOWS);

    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(plan.source).toBe('rules');
  });

  it('includes adopted swaps in the prompt and in the cache key', async () => {
    modelReturns(VALID_PLAN);
    modelReturns(VALID_PLAN);
    const swap = { title: 'Metro commute', fromHabit: 'Drive', toHabit: 'Metro' };

    await generatePlan(PROFILE, POINTS, WINDOWS, []);
    await generatePlan(PROFILE, POINTS, WINDOWS, [swap]);

    expect(generateContent).toHaveBeenCalledTimes(2);
    const prompt = JSON.parse(generateContent.mock.calls[1][0] as string);
    expect(prompt.adoptedSwaps).toEqual([swap]);
  });
});

describe('analyseRoom', () => {
  const PHOTO = 'data:image/jpeg;base64,AAAA';
  const FINDING = {
    title: 'Gap under balcony door',
    issue: 'Outdoor air leaks in under the door.',
    fix: 'Fit a door sweep or draught stopper.',
    category: 'leak',
    impact: 'high',
    cost: 'low',
    point: { x: 0.4, y: 0.7 },
  };

  it('rejects SVG and malformed data URLs without calling Gemini', async () => {
    expect(await analyseRoom('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(await analyseRoom('not-a-data-url')).toBeNull();
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('returns numbered, validated findings', async () => {
    modelReturns([FINDING]);

    const findings = await analyseRoom(PHOTO);

    expect(findings).toHaveLength(1);
    expect(findings?.[0]).toMatchObject({ number: 1, category: 'leak', point: { x: 0.4, y: 0.7 } });
  });

  it('treats an empty list as inconclusive and does not retry', async () => {
    modelReturns([]);

    expect(await analyseRoom(PHOTO)).toBeNull();
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('returns null after two responses that contain only invalid findings', async () => {
    modelReturns([{ ...FINDING, fix: 'Cuts leakage by 40%' }]);
    modelReturns([{ ...FINDING, category: 'magic' }]);

    expect(await analyseRoom(PHOTO)).toBeNull();
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});

describe('askAssistant', () => {
  const FORECAST: HourlyForecast = { updatedAt: '10:00', source: 'test', points: POINTS };

  it('allows the reply to cite forecast values it was given', async () => {
    modelReturns({ replyText: 'The AQI is 200 right now, so keep windows shut until 13:00.' });

    const reply = await askAssistant('Should I open windows?', PROFILE, FORECAST, WINDOWS);

    expect(reply?.replyText).toContain('200');
  });

  it('retries, then gives up, when the reply invents a number', async () => {
    modelReturns({ replyText: 'A purifier removes 85% of particles.' });
    modelReturns({ replyText: 'A purifier removes 85% of particles.' });

    const reply = await askAssistant('Does a purifier help?', PROFILE, FORECAST, WINDOWS);

    expect(reply).toBeNull();
    const retryPrompt = JSON.parse(generateContent.mock.calls[1][0] as string);
    expect(retryPrompt.correctionNotice).toBeDefined();
  });

  it('attaches a recommended action only when it is complete and valid', async () => {
    modelReturns({
      replyText: 'Run the purifier this evening.',
      recommendedAction: {
        type: 'run_purifier',
        title: 'Run the purifier',
        start: '18:00',
        end: '21:00',
        memberId: 'unknown',
      },
    });

    const reply = await askAssistant('What should I do tonight?', PROFILE, FORECAST, WINDOWS);

    expect(reply?.recommendedAction).toEqual({
      type: 'run_purifier',
      title: 'Run the purifier',
      start: '18:00',
      end: '21:00',
      memberId: null,
    });
  });

  it('returns null on a quota error without retrying', async () => {
    generateContent.mockRejectedValueOnce(new Error('Resource exhausted: quota'));

    expect(await askAssistant('Hi', PROFILE, null, WINDOWS)).toBeNull();
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});
