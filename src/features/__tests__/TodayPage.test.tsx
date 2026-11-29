import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { TodayPage } from '../today/TodayPage';
import { currentForecastProvider } from '../../services/forecast';
import { generateGeminiPlan } from '../../services/gemini';
import { savePlanToFirestore, loadPlanFromFirestore } from '../../services/firebase';
import { makeForecast } from '../../test/forecastFixture';
import { STORAGE_KEYS, localDateKey } from '../../services/storage';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TodayPage', () => {
  it('shows the current AQI, forecast source and the best and worst windows', async () => {
    renderWithProviders(<TodayPage />);

    expect(await screen.findByText(/Best Window: 13:00–16:00/)).toBeInTheDocument();
    expect(screen.getByText(/Worst Window: 07:00 – 10:00/)).toBeInTheDocument();
    expect(screen.getByText(/fetched at 06:00/)).toBeInTheDocument();
  });

  it('labels a rule-based plan honestly when Gemini is unavailable', async () => {
    renderWithProviders(<TodayPage />);

    expect(await screen.findByText(/Rule-based plan/)).toBeInTheDocument();
    expect(generateGeminiPlan).toHaveBeenCalledTimes(1);
  });

  it('ticks an action, updates the progress count and persists completion', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TodayPage />);

    const boxes = await screen.findAllByRole('checkbox', { name: /Mark done/ });
    expect(screen.getAllByText(new RegExp(`0 of ${boxes.length}`)).length).toBeGreaterThan(0);

    await user.click(boxes[0]);

    expect(boxes[0]).toBeChecked();
    expect(screen.getAllByText(new RegExp(`1 of ${boxes.length}`)).length).toBeGreaterThan(0);
    const lastSave = vi.mocked(savePlanToFirestore).mock.calls.at(-1)!;
    expect(Object.values(lastSave[1].completionMap)).toContain(true);
  });

  it('opens an impact receipt from an action pill and closes it with Escape', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TodayPage />);

    const pills = await screen.findAllByRole('button', { name: /µg PM2\.5/ });
    await user.click(pills[0]);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Impact Receipt/i)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows an error with a working retry when the forecast cannot be loaded', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(currentForecastProvider.getHourly).mockRejectedValueOnce(new Error('Network down'));
    renderWithProviders(<TodayPage />);

    expect(await screen.findByText('Network down')).toBeInTheDocument();

    vi.mocked(currentForecastProvider.getHourly).mockResolvedValueOnce(makeForecast());
    await user.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText(/Best Window/)).toBeInTheDocument();
  });

  it('replaces the rule-based plan with a validated Gemini plan when one arrives', async () => {
    vi.mocked(generateGeminiPlan).mockImplementationOnce(async (profile, points, windows) => {
      const { generateRuleBasedPlan } = await import('../../lib/impact/rulePlanner');
      const [first] = generateRuleBasedPlan(profile, points, windows);
      return { source: 'gemini', actions: [{ ...first, id: 'g1', title: 'Gemini suggestion' }] };
    });
    renderWithProviders(<TodayPage />);

    expect(await screen.findByText('Gemini suggestion')).toBeInTheDocument();
    expect(screen.getByText(/Planned by Gemini/i)).toBeInTheDocument();
  });

  it('restores completion state saved earlier today', async () => {
    const { generateRuleBasedPlan } = await import('../../lib/impact/rulePlanner');
    const { findBestAndWorstWindows } = await import('../../lib/aqi');
    const { DEMO_PROFILE } = await import('../../types/demoProfile');
    const points = makeForecast().points;
    const saved = generateRuleBasedPlan(DEMO_PROFILE, points, findBestAndWorstWindows(points));
    vi.mocked(loadPlanFromFirestore).mockResolvedValueOnce({
      actions: saved,
      completionMap: { [saved[0].id]: true },
    });
    renderWithProviders(<TodayPage />);

    const box = await screen.findByRole('checkbox', { name: `Mark done: ${saved[0].title}` });
    expect(box).toBeChecked();
  });

  describe('actions added from the Simulator or Assistant', () => {
    const custom = {
      id: 'sim_exercise_1400_m1',
      type: 'move_activity_indoors' as const,
      memberId: null,
      start: '14:00',
      end: '15:00',
      title: 'Exercise indoors (from simulator)',
      reason: '',
      params: {},
      completed: false,
      impact: { exposureAvoidedUg: 12, co2SavedKg: null },
    };
    const customKey = STORAGE_KEYS.customPlanActions(localDateKey());

    async function savedPlanWith(extra: typeof custom) {
      const { generateRuleBasedPlan } = await import('../../lib/impact/rulePlanner');
      const { findBestAndWorstWindows } = await import('../../lib/aqi');
      const { DEMO_PROFILE } = await import('../../types/demoProfile');
      const points = makeForecast().points;
      const rulePlan = generateRuleBasedPlan(DEMO_PROFILE, points, findBestAndWorstWindows(points));
      return { actions: [...rulePlan, extra], completionMap: {} };
    }

    it('merges them into the plan', async () => {
      renderWithProviders(<TodayPage />, { storage: { [customKey]: [custom] } });

      expect(await screen.findByText(custom.title)).toBeInTheDocument();
    });

    it('drops one the user removed, even if an earlier saved plan still lists it', async () => {
      vi.mocked(loadPlanFromFirestore).mockResolvedValueOnce(await savedPlanWith(custom));
      // Keep Gemini pending so the saved plan is what's on screen
      vi.mocked(generateGeminiPlan).mockReturnValueOnce(new Promise(() => {}));
      renderWithProviders(<TodayPage />, { storage: { [customKey]: [] } });

      await screen.findAllByRole('checkbox', { name: /Mark done/ });
      expect(screen.queryByText(custom.title)).not.toBeInTheDocument();
    });
  });

  it('names the member on member-specific actions so same-titled actions stay distinct', async () => {
    vi.mocked(generateGeminiPlan).mockImplementationOnce(async (profile, points, windows) => {
      const { generateRuleBasedPlan } = await import('../../lib/impact/rulePlanner');
      const [first] = generateRuleBasedPlan(profile, points, windows);
      const [m1, m2] = profile.members;
      const mask = { ...first, type: 'wear_mask' as const, title: 'Wear N95 mask during commute' };
      return {
        source: 'gemini',
        actions: [
          { ...mask, id: 'g1', memberId: m1.id },
          { ...mask, id: 'g2', memberId: m2.id },
        ],
      };
    });
    renderWithProviders(<TodayPage />);

    expect(
      await screen.findByRole('checkbox', {
        name: 'Mark done: Dadi: Wear N95 mask during commute',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'Mark done: Aarav: Wear N95 mask during commute' }),
    ).toBeInTheDocument();
  });
});
