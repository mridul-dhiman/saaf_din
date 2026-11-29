import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../test/renderWithProviders';
import { OnboardingPage } from '../onboarding/OnboardingPage';
import { DEMO_PROFILE } from '../../types/demoProfile';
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
  // Some tests override the geocoder; restore the default single match each time
  vi.mocked(currentForecastProvider.searchPlaces).mockImplementation(async () => [
    {
      id: 1,
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      latitude: 28.63,
      longitude: 77.21,
    },
  ]);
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

  it('starts a first-time visitor with no location and an empty household', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    expect(await screen.findByRole('textbox', { name: /Search for your city/ })).toHaveValue('');
    expect(screen.getByText(/Pick a place from the search results/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /2\s*Family/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /3\s*Habits/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Mumbai' }));
    await user.click(screen.getByRole('button', { name: /Continue/ }));

    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
    expect(screen.getByText(/Add at least one household member/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /3\s*Habits/ })).toBeDisabled();
  });

  it('says so when a search finds nothing, and does not accept the typed text as a place', async () => {
    const user = userEvent.setup();
    vi.mocked(currentForecastProvider.searchPlaces).mockResolvedValue([]);
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.type(await screen.findByRole('textbox', { name: /Search for your city/ }), 'xqzvv');

    expect(await screen.findByRole('status')).toHaveTextContent('No places found for “xqzvv”');
    expect(screen.queryByText(/US AQI/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled();
  });

  it('ignores a slower reply for an earlier, shorter query', async () => {
    const user = userEvent.setup();
    const delhi = {
      id: 1,
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      latitude: 28.6,
      longitude: 77.2,
    };
    vi.mocked(currentForecastProvider.searchPlaces).mockImplementation((q: string) =>
      q === 'xq'
        ? new Promise((resolve) => setTimeout(() => resolve([delhi]), 50))
        : Promise.resolve([]),
    );
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.type(await screen.findByRole('textbox', { name: /Search for your city/ }), 'xqzvv');
    await new Promise((r) => setTimeout(r, 80));

    expect(screen.queryByRole('button', { name: /New Delhi/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('xqzvv');
  });

  it('picks a searched place, adds a member and saves the completed profile', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.type(
      await screen.findByRole('textbox', { name: /Search for your city/ }),
      'New Del',
    );
    await user.click(await screen.findByRole('button', { name: /New Delhi/ }));
    expect(await screen.findByText(/US AQI/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/ }));

    await user.type(screen.getByRole('textbox', { name: 'New member name' }), 'Meera');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'New member age group' }),
      'elderly',
    );
    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    expect(screen.getByText('Meera')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Continue/ }));
    await user.selectOptions(screen.getByLabelText('Commute Mode'), 'metro');
    await user.click(screen.getByRole('button', { name: /Save/ }));

    expect(await screen.findByText('Today screen')).toBeInTheDocument();
    const saved = vi.mocked(saveProfileToFirestore).mock.calls.at(-1)![0];
    expect(saved.location).toEqual({ name: 'New Delhi, Delhi', lat: 28.63, lon: 77.21 });
    expect(saved.members).toEqual([
      expect.objectContaining({ name: 'Meera', ageGroup: 'elderly' }),
    ]);
    expect(saved.commute.mode).toBe('metro');
    expect(saved.cookingTimes?.length).toBeGreaterThan(0);
  });

  it('lets a returning user jump straight to any step with their saved household', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding' });

    expect(await screen.findByRole('textbox', { name: /Search for your city/ })).toHaveValue(
      'New Delhi, South Ext',
    );
    await user.click(screen.getByRole('button', { name: /3\s*Habits/ }));
    expect(screen.getByRole('button', { name: /3\s*Habits/ })).toHaveAttribute(
      'aria-current',
      'step',
    );

    await user.click(screen.getByRole('button', { name: /Save/ }));
    const saved = vi.mocked(saveProfileToFirestore).mock.calls.at(-1)![0];
    expect(saved.members.map((m) => m.name)).toEqual(['Dadi', 'Aarav', 'Priya', 'Rohan']);
  });

  it('shows the whole form in Hindi for a Hindi profile', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, {
      route: '/onboarding',
      profile: { ...DEMO_PROFILE, language: 'hi' },
    });

    expect(
      await screen.findByRole('textbox', { name: 'अपना शहर या इलाक़ा खोजें' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /3\s*आदतें/ }));
    expect(screen.getByLabelText('आवागमन का साधन')).toHaveDisplayValue('कार (पेट्रोल)');
    expect(screen.getByText(/चिकित्सीय सलाह का विकल्प नहीं है/)).toBeInTheDocument();
  });

  it('explains inline, without a popup, when GPS is unavailable', async () => {
    const user = userEvent.setup();
    const original = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
    renderWithProviders(<OnboardingRoutes />, { route: '/onboarding', profile: null });

    await user.click(await screen.findByRole('button', { name: /GPS/ }));

    expect(screen.getByRole('alert')).toHaveTextContent(/not supported by your browser/);
    Object.defineProperty(navigator, 'geolocation', { value: original, configurable: true });
  });

  it('allows removing the last member, then requires one before continuing', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingRoutes />, {
      route: '/onboarding',
      profile: { ...DEMO_PROFILE, members: [DEMO_PROFILE.members[0]] },
    });
    await user.click(await screen.findByRole('button', { name: /2\s*Family/ }));

    await user.click(screen.getByRole('button', { name: /^Remove / }));

    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled();
  });
});
