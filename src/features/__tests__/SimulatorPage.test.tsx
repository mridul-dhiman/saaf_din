import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { SimulatorPage } from '../simulator/SimulatorPage';
import { loadCustomPlanActions } from '../../services/customPlan';
import { DEMO_PROFILE } from '../../types/demoProfile';
import { currentForecastProvider } from '../../services/forecast';
import { makeForecast } from '../../test/forecastFixture';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

describe('SimulatorPage', () => {
  it('compares the household commute against a metro alternative with computed figures', async () => {
    renderWithProviders(<SimulatorPage />);

    expect(
      await screen.findByText(/Switching from solo petrol car to Metro rail/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Solo Petrol Car \(18 km\)/)).toBeInTheDocument();
  });

  it('recomputes the verdict when the activity changes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />);
    const commuteVerdict = (await screen.findByText(/Switching from solo petrol car/)).textContent;

    await user.selectOptions(screen.getByLabelText(/Routine Activity/), 'ventilation');

    expect(screen.queryByText(commuteVerdict!)).not.toBeInTheDocument();
  });

  it('offers every household member as a comparison subject', async () => {
    renderWithProviders(<SimulatorPage />);
    await screen.findByText(/Switching from solo petrol car/);

    const memberSelect = screen.getByLabelText(/Family Member/) as HTMLSelectElement;
    const names = Array.from(memberSelect.options).map((o) => o.textContent);

    expect(names).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Dadi'),
        expect.stringContaining('Aarav'),
        expect.stringContaining('Priya'),
        expect.stringContaining('Rohan'),
      ]),
    );
  });

  it("adds the simulated alternative to today's plan with a computed receipt, and removes it again", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />);
    await screen.findByText(/Switching from solo petrol car/);

    const add = screen.getByRole('button', { name: /Add to My Plan/ });
    expect(add).toHaveAttribute('aria-pressed', 'false');
    await user.click(add);

    expect(screen.getByRole('button', { name: /Added to My Plan/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const [saved] = loadCustomPlanActions();
    expect(saved).toMatchObject({ type: 'change_commute_mode', start: '08:30' });
    expect(saved.impact.co2SavedKg).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Added to My Plan/ }));
    expect(loadCustomPlanActions()).toEqual([]);
  });

  it('tracks the added state per scenario rather than globally', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />);
    await screen.findByText(/Switching from solo petrol car/);

    await user.click(screen.getByRole('button', { name: /Add to My Plan/ }));
    await user.selectOptions(screen.getByLabelText(/Routine Activity/), 'exercise');

    expect(screen.getByRole('button', { name: /Add to My Plan/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('disables adding when the commute cannot be simulated', async () => {
    renderWithProviders(<SimulatorPage />, {
      profile: { ...DEMO_PROFILE, commute: { ...DEMO_PROFILE.commute, distanceKm: 0 } },
    });

    expect(await screen.findByRole('button', { name: /Add to My Plan/ })).toBeDisabled();
  });

  it('keeps Add disabled until the forecast has loaded, so the saved receipt is complete', async () => {
    const user = userEvent.setup();
    let resolveForecast: (f: ReturnType<typeof makeForecast>) => void = () => {};
    vi.mocked(currentForecastProvider.getHourly).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveForecast = resolve;
      }),
    );
    renderWithProviders(<SimulatorPage />);

    const add = await screen.findByRole('button', { name: /Add to My Plan/ });
    expect(add).toBeDisabled();

    resolveForecast(makeForecast());
    await waitFor(() => expect(add).toBeEnabled());

    await user.selectOptions(screen.getByLabelText(/Routine Activity/), 'exercise');
    await user.click(screen.getByRole('button', { name: /Add to My Plan/ }));
    expect(loadCustomPlanActions()[0].impact.exposureAvoidedUg).toBeGreaterThan(0);
  });
});
