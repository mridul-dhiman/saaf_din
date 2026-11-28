import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { SimulatorPage } from '../simulator/SimulatorPage';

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
});
