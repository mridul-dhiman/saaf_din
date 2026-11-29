import { Schema } from 'firebase/ai';
import type { HourlyForecast, HourlyForecastPoint, Profile } from '../types';
import type { DayWindowsResult } from '../lib/aqi';
import type { EnrichedAction } from '../lib/impact/rulePlanner';
import { ALLOWED_ACTION_TYPES } from '../lib/ai';

/** Response schemas, system instructions and request payloads for the three Gemini calls. */

const languageName = (profile: Profile) => (profile.language === 'hi' ? 'Hindi' : 'English');

// -----------------------------------------------------------------------------
// 1. Daily plan
// -----------------------------------------------------------------------------

const planActionSchema = Schema.object({
  properties: {
    type: Schema.enumString({
      enum: ALLOWED_ACTION_TYPES,
    }),
    memberId: Schema.string(),
    start: Schema.string(),
    end: Schema.string(),
    title: Schema.string(),
    reason: Schema.string(),
    params: Schema.object({
      properties: {
        mask: Schema.string(),
        intensity: Schema.string(),
        baselineMode: Schema.string(),
        targetMode: Schema.string(),
        originalStart: Schema.string(),
        originalEnd: Schema.string(),
        worstStart: Schema.string(),
        worstEnd: Schema.string(),
      },
      optionalProperties: [
        'mask',
        'intensity',
        'baselineMode',
        'targetMode',
        'originalStart',
        'originalEnd',
        'worstStart',
        'worstEnd',
      ],
    }),
  },
  optionalProperties: ['memberId', 'params'],
});

export const planResponseSchema = Schema.array({
  items: planActionSchema,
});

/** The subset of an adopted habit swap that is sent to Gemini as context. */
export interface SwapPromptInfo {
  title: string;
  fromHabit: string;
  toHabit: string;
}

export function planSystemInstruction(profile: Profile): string {
  return `You are SaafDin, a specialized urban air quality routine planner for Indian cities.
Suggest 4 to 6 concise, actionable daily recommendations for this specific household based on their profile, adopted habit swaps, and the outdoor forecast.
The user's preferred language is ${languageName(profile)}.

HARD RULES:
1. NEVER produce or invent numbers, measurements, quantities, micrograms (µg), percentages, durations, or cigarette figures in "title" or "reason". The application code calculates all quantitative impacts separately using official EPA/GHG formulas.
2. If an action targets a specific family member, set "memberId" to their exact ID from the profile. If for the whole household, leave null. Do NOT invent unknown member IDs.
3. Keep titles short imperatives under 60 characters (e.g. "Wear N95 mask during morning transit", "Open windows for afternoon ventilation").
4. Keep reasons to one short sentence explaining why in plain language (no numbers).
5. Times belong in "start" and "end" (HH:mm format, end > start), NOT in text.
6. Do NOT suggest overlapping actions for the same family member.
7. Use only action types from: ${ALLOWED_ACTION_TYPES.join(', ')}.
8. Windows affect the whole home: "ventilate", "keep_closed" and "run_purifier" are household-wide (memberId null). Never schedule "ventilate" at a time that overlaps "keep_closed" or "run_purifier" (the purifier needs windows shut).
9. Only suggest "ventilate" if canVentilateToday is true, and only inside bestVentilationWindow; never during worstWindow.
10. If the plan both opens and shuts windows, say the part of the day in each title (e.g. "Open windows in the clean afternoon", "Keep windows shut during the morning peak") so they don't read as contradictory.`;
}

export function planRequest(
  profile: Profile,
  forecastPoints: HourlyForecastPoint[],
  windows: DayWindowsResult,
  adoptedSwaps: SwapPromptInfo[],
  hint: string,
): string {
  return JSON.stringify({
    profile: {
      location: profile.location.name,
      members: profile.members.map((m) => ({
        id: m.id,
        name: m.name,
        ageGroup: m.ageGroup,
        sensitivities: m.sensitivities,
        routine: m.routine,
      })),
      commute: profile.commute,
      cookingFuel: profile.cookingFuel,
      hasExhaust: profile.hasExhaust,
      hasPurifier: profile.hasPurifier,
    },
    forecastSummary: {
      currentAqi: forecastPoints[0]?.us_aqi,
      currentPm25: forecastPoints[0]?.pm2_5,
      bestVentilationWindow: windows.bestWindow,
      worstWindow: windows.worstWindow,
      canVentilateToday: windows.canVentilateToday,
    },
    adoptedSwaps: adoptedSwaps.map(({ title, fromHabit, toHabit }) => ({
      title,
      fromHabit,
      toHabit,
    })),
    ...(hint && {
      validationCorrectionNotice: `CRITICAL: Your previous generation failed validation with error: "${hint}". Correct this in the output.`,
    }),
  });
}

// -----------------------------------------------------------------------------
// 2. Room scan
// -----------------------------------------------------------------------------

const roomFindingItemSchema = Schema.object({
  properties: {
    title: Schema.string(),
    issue: Schema.string(),
    fix: Schema.string(),
    category: Schema.enumString({ enum: ['leak', 'airflow', 'source', 'filtration'] }),
    impact: Schema.enumString({ enum: ['high', 'medium', 'low'] }),
    cost: Schema.enumString({ enum: ['free', 'low', 'medium'] }),
    point: Schema.object({
      properties: {
        x: Schema.number(),
        y: Schema.number(),
      },
    }),
  },
});

export const roomScanResponseSchema = Schema.array({
  items: roomFindingItemSchema,
});

export const ROOM_SCAN_SYSTEM_INSTRUCTION = `You are an expert indoor air quality assistant. Inspect the photo of a room for:
1. Leak points (gaps around balcony doors, unsealed windows, AC conduit wall entries)
2. Airflow obstructions (purifiers pushed against walls, blocked intake vents, closed corridors)
3. Unvented combustion sources (incense/agarbatti, dhoop, open kitchen gas fumes, unvented heating)
4. Filtration opportunities (placement of portable air purifiers)

CRITICAL RULES:
- NEVER produce numbers, measurements, or µg/m³ quantities in title, issue, or fix.
- Category must be one of: leak, airflow, source, filtration.
- Impact must be one of: high, medium, low.
- Cost must be one of: free, low, medium.
- Point coordinates x and y must be normalized fractions between 0.0 and 1.0 locating the feature on the image.
- If the photo is not the interior of a room (for example a person, an animal, food, an object close-up or an outdoor scene), return an empty array. Do not invent findings.`;

export function roomScanRequest(base64Jpeg: string, hint: string) {
  const ask = 'Inspect this room for air infiltration leaks and air cleaner placement.';
  return [
    { inlineData: { mimeType: 'image/jpeg', data: base64Jpeg } },
    hint ? `${ask} Correction note: ${hint}` : ask,
  ];
}

// -----------------------------------------------------------------------------
// 3. Assistant chat
// -----------------------------------------------------------------------------

export const assistantReplySchema = Schema.object({
  properties: {
    replyText: Schema.string(),
    recommendedAction: Schema.object({
      properties: {
        type: Schema.enumString({ enum: ALLOWED_ACTION_TYPES }),
        title: Schema.string(),
        start: Schema.string(),
        end: Schema.string(),
        memberId: Schema.string(),
      },
      optionalProperties: ['memberId'],
    }),
  },
  optionalProperties: ['recommendedAction'],
});

export function assistantSystemInstruction(profile: Profile): string {
  return `You are SaafDin, a helpful air quality assistant for Indian households.
Answer user questions grounded in their family profile, today's atmospheric forecast, and their daily action plan.
Respond in ${languageName(profile)}.

HARD RULES:
1. Keep answers concise (2 to 3 sentences max).
2. DO NOT invent fake sensor readings, vitals, measurements, or quantities. If citing numbers, you may cite ONLY values explicitly supplied in the forecast context (e.g. current AQI).
3. If recommending an action matching an ActionType (${ALLOWED_ACTION_TYPES.join(', ')}), structure recommendedAction. Title must NOT contain numbers.
4. Output JSON schema format: { "replyText": string, "recommendedAction": { "type": ActionType, "title": string, "start": "HH:00", "end": "HH:00", "memberId": string | null } }`;
}

/** The only numbers the Assistant may quote: values taken from today's forecast. */
export function allowedForecastValues(
  forecast: HourlyForecast | null,
  windows: DayWindowsResult,
): (number | string)[] {
  const values: (number | string)[] = [];
  const now = forecast?.points[0];
  if (now?.us_aqi != null) values.push(now.us_aqi);
  if (now?.pm2_5 != null) values.push(now.pm2_5);
  for (const w of [windows.bestWindow, windows.worstWindow]) {
    if (!w) continue;
    values.push(w.startTime, w.endTime);
    if (w.meanPm25 !== null) values.push(Math.round(w.meanPm25));
  }
  return values;
}

export function assistantRequest(
  question: string,
  profile: Profile,
  forecast: HourlyForecast | null,
  windows: DayWindowsResult,
  currentPlan: EnrichedAction[],
  hint: string,
): string {
  return JSON.stringify({
    query: question,
    language: profile.language,
    profile: {
      location: profile.location.name,
      members: profile.members,
      commute: profile.commute,
      hasPurifier: profile.hasPurifier,
    },
    forecast: {
      currentAqi: forecast?.points[0]?.us_aqi,
      currentPm25: forecast?.points[0]?.pm2_5,
      bestWindow: windows.bestWindow,
      worstWindow: windows.worstWindow,
    },
    currentPlan: currentPlan.map(({ type, title, start, end }) => ({ type, title, start, end })),
    ...(hint && {
      correctionNotice: `CRITICAL: Previous reply failed validation: "${hint}". Do not invent numeric figures.`,
    }),
  });
}
