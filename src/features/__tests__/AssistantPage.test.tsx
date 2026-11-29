import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { AssistantPage } from '../assistant/AssistantPage';
import { askAssistant } from '../../services/gemini';
import { STORAGE_KEYS, localDateKey } from '../../services/storage';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AssistantPage', () => {
  it('shows the non-medical disclaimer', async () => {
    renderWithProviders(<AssistantPage />);

    expect(await screen.findByText(/consult a doctor or healthcare provider/)).toBeInTheDocument();
  });

  it('falls back to a deterministic, forecast-grounded reply when Gemini is unavailable', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AssistantPage />);

    await user.type(
      await screen.findByRole('textbox', { name: 'Ask the assistant' }),
      'When should I open the window?',
    );
    await user.click(screen.getByRole('button', { name: /Send/ }));

    expect(
      await screen.findByText(/safest ventilation window is between 13:00 and 16:00/),
    ).toBeInTheDocument();
    expect(askAssistant).toHaveBeenCalledWith(
      'When should I open the window?',
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it('renders a Gemini reply and lets the user add its recommended action to the plan', async () => {
    const user = userEvent.setup();
    vi.mocked(askAssistant).mockResolvedValueOnce({
      replyText: 'Run the purifier while the evening peak passes.',
      recommendedAction: {
        type: 'run_purifier',
        title: 'Run the purifier this evening',
        start: '18:00',
        end: '21:00',
        memberId: null,
      },
    });
    renderWithProviders(<AssistantPage />);

    await user.type(
      await screen.findByRole('textbox', { name: 'Ask the assistant' }),
      'Evening plan?',
    );
    await user.click(screen.getByRole('button', { name: /Send/ }));
    expect(
      await screen.findByText(/Run the purifier while the evening peak passes/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add to my plan/ }));

    expect(screen.getByRole('button', { name: /Added to plan/ })).toBeDisabled();
    const key = STORAGE_KEYS.customPlanActions(localDateKey());
    const saved = JSON.parse(localStorage.getItem(key)!);
    expect(saved[0]).toMatchObject({ type: 'run_purifier', start: '18:00', end: '21:00' });
  });

  it('does not send an empty question', async () => {
    renderWithProviders(<AssistantPage />);

    expect(await screen.findByRole('button', { name: /Send/ })).toBeDisabled();
  });
});
