import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/renderWithProviders';
import { HowWeCalculatePage } from '../how-we-calculate/HowWeCalculatePage';
import { PURIFIER_WATTS } from '../../lib/impact/constants';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

describe('HowWeCalculatePage', () => {
  it('states the governing rule that Gemini never produces numbers', async () => {
    renderWithProviders(<HowWeCalculatePage />);

    expect(await screen.findByText(/Gemini never produces numbers/)).toBeInTheDocument();
  });

  it('renders constants from the impact model rather than hard-coded copy', async () => {
    renderWithProviders(<HowWeCalculatePage />);

    expect(
      await screen.findByText(new RegExp(`Purifier Power \\(${PURIFIER_WATTS}W\\)`)),
    ).toBeInTheDocument();
  });
});
