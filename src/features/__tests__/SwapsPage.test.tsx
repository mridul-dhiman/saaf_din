import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { SwapsPage } from '../swaps/SwapsPage';
import { saveSwapsToFirestore } from '../../services/firebase';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('SwapsPage', () => {
  it('scores swaps with computed exposure and CO2 figures from the forecast', async () => {
    renderWithProviders(<SwapsPage />);

    expect(
      await screen.findByRole('heading', { name: 'Morning Office Commute' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/µg PM2\.5/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/kg/).length).toBeGreaterThan(0);
  });

  it('filters the catalogue by category', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SwapsPage />);
    await screen.findByRole('heading', { name: 'Morning Office Commute' });

    await user.click(screen.getByRole('button', { name: 'Cooking' }));

    expect(screen.getByRole('button', { name: 'Cooking' })).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.queryByRole('heading', { name: 'Morning Office Commute' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Evening Home Cooking' })).toBeInTheDocument();
  });

  it('adopts and un-adopts a swap and persists the choice', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SwapsPage />);

    const adopt = await screen.findByRole('button', { name: /Adopt Swap: Morning Daily Puja/ });
    expect(adopt).toHaveAttribute('aria-pressed', 'false');

    await user.click(adopt);

    const adopted = screen.getByRole('button', { name: /Adopted: Morning Daily Puja/ });
    expect(adopted).toHaveAttribute('aria-pressed', 'true');
    expect(vi.mocked(saveSwapsToFirestore).mock.calls.at(-1)![0]).toContain('swap_daily_puja');

    await user.click(adopted);
    expect(vi.mocked(saveSwapsToFirestore).mock.calls.at(-1)![0]).not.toContain('swap_daily_puja');
  });

  it('starts a new user with nothing adopted, so Swaps agrees with the plan', async () => {
    renderWithProviders(<SwapsPage />);

    await screen.findByRole('heading', { name: 'Morning Office Commute' });
    expect(screen.queryAllByRole('button', { name: /^Adopted:/ })).toHaveLength(0);
    expect(
      screen.getByRole('button', { name: /Adopt Swap: Morning Office Commute/ }),
    ).toHaveAttribute('aria-pressed', 'false');
  });
});
