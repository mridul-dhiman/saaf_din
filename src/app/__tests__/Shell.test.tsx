import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../test/renderWithProviders';
import { Shell } from '../Shell';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

function App() {
  return (
    <Routes>
      <Route path="/" element={<Shell />}>
        <Route path="today" element={<p>Today content</p>} />
        <Route path="swaps" element={<p>Swaps content</p>} />
        <Route path="onboarding" element={<p>Onboarding content</p>} />
      </Route>
    </Routes>
  );
}

describe('Shell', () => {
  it('sends a first-time visitor with no profile to onboarding', async () => {
    renderWithProviders(<App />, { route: '/today', profile: null });

    expect(await screen.findByText('Onboarding content')).toBeInTheDocument();
  });

  it('navigates between screens from the main navigation', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/today' });

    const nav = await screen.findByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('link', { name: 'Swaps' }));

    expect(screen.getByText('Swaps content')).toBeInTheDocument();
  });

  it('switches the interface to Hindi and persists the choice on the profile', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/today' });

    const [hindi] = await screen.findAllByRole('button', { name: /Hindi/ });
    await user.click(hindi);

    expect(hindi).toHaveAttribute('aria-pressed', 'true');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'आज' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('saafdin_profile')!).language).toBe('hi');
  });

  it('offers a skip link to the main content', async () => {
    renderWithProviders(<App />, { route: '/today' });

    expect(await screen.findByRole('link', { name: 'Skip to main content' })).toHaveAttribute(
      'href',
      '#main-content',
    );
  });

  it('shows neutral placeholders, not the demo household, before onboarding is finished', async () => {
    renderWithProviders(<App />, { route: '/onboarding', profile: null });

    expect(await screen.findByText('Onboarding content')).toBeInTheDocument();
    expect(screen.getAllByText('Set up your household').length).toBeGreaterThan(0);
    expect(screen.queryByText(/South Ext/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dadi's Household/)).not.toBeInTheDocument();
  });

  it("shows the saved household's name and location once a profile exists", async () => {
    renderWithProviders(<App />, { route: '/today' });

    expect(await screen.findByText("Dadi's Household")).toBeInTheDocument();
    expect(screen.getAllByText('New Delhi, South Ext').length).toBeGreaterThan(0);
  });
});
