import { vi } from 'vitest';
import type { Profile, HourlyForecastPoint } from '../../types';
import type { DayWindowsResult } from '../../lib/aqi';
import { generateRuleBasedPlan } from '../../lib/impact/rulePlanner';

// Automatic mock used by component tests: Gemini is "unavailable", so the app
// exercises its deterministic fallbacks.
export const GEMINI_MODEL = 'gemini-test';
export const generatePlan = vi.fn(
  async (profile: Profile, points: HourlyForecastPoint[], windows: DayWindowsResult) => ({
    source: 'rules' as const,
    actions: generateRuleBasedPlan(profile, points, windows),
  }),
);
export const generateGeminiPlan = generatePlan;
export const analyseRoom = vi.fn(async () => null);
export const askAssistant = vi.fn(async () => null);
