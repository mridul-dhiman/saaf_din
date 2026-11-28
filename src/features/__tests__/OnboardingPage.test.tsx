import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../test/renderWithProviders';
import { OnboardingPage } from '../onboarding/OnboardingPage';
import { saveProfileToFirestore } from '../../services/firebase';
import { currentForecastProvider } from '../../services/forecast';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

function OnboardingRoutes() {
  return (
    <Routes>
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/today" element={<p>Today screen</p>} />
    </Routes>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('OnboardingPage', () => {
  it('shows the privacy and medical disclaimer', async () => {
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    expect(await screen.findByText(/does not replace medical advice/)).toBeInTheDocument();
  });

  it('loads the demo household and goes to Today', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.click(await screen.findByRole('button', { name: /Try a demo household/ }));

    expect(await screen.findByText('Today screen')).toBeInTheDocument();
    expect(localStorage.getItem('saafdin_is_demo')).toBe('true');
  });

  it('searches places through the forecast provider', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.type(
      await screen.findByRole('textbox', { name: /Search for your city/ }),
      'New Del',
    );

    expect(currentForecastProvider.searchPlaces).toHaveBeenCalled();
  });

  it('adds a family member and saves the completed profile', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.click(await screen.findByRole('button', { name: /Continue/ }));
    await user.type(screen.getByRole('textbox', { name: 'New member name' }), 'Meera');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'New member age group' }),
      'elderly',
    );
    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    expect(screen.getByText('Meera')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Continue/ }));
    await user.click(screen.getByRole('button', { name: /Save/ }));

    expect(await screen.findByText('Today screen')).toBeInTheDocument();
    const saved = vi.mocked(saveProfileToFirestore).mock.calls.at(-1)![0];
    expect(saved.members).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Meera', ageGroup: 'elderly' })]),
    );
  });

  it('saves edited habits from step 3 into the profile', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.click(await screen.findByRole('button', { name: /3\s*Habits/ }));
    expect(screen.getByRole('button', { name: /3\s*Habits/ })).toHaveAttribute(
      'aria-current',
      'step',
    );

    await user.selectOptions(screen.getByLabelText('Commute Mode'), 'metro');
    await user.click(screen.getByLabelText(/HEPA Air Purifier/));
    await user.click(screen.getByRole('button', { name: /Save/ }));

    const saved = vi.mocked(saveProfileToFirestore).mock.calls.at(-1)![0];
    expect(saved.commute.mode).toBe('metro');
    expect(typeof saved.hasPurifier).toBe('boolean');
    expect(saved.cookingTimes?.length).toBeGreaterThan(0);
  });
});
