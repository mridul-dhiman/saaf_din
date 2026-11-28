import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { RoomScanPage } from '../room-scan/RoomScanPage';
import { analyseRoom } from '../../services/gemini';

vi.mock('../../services/firebase');
vi.mock('../../services/gemini');
vi.mock('../../services/forecast');

describe('RoomScanPage', () => {
  it('states that photos are not stored', async () => {
    renderWithProviders(<RoomScanPage />);

    expect(await screen.findByText(/never stored in Firestore/)).toBeInTheDocument();
  });

  it('shows the sample room as a clearly labelled example without calling Gemini', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RoomScanPage />);

    await user.click(await screen.findByRole('button', { name: /Try with Sample Room/ }));

    expect(screen.getByText('Example result')).toBeInTheDocument();
    expect(analyseRoom).not.toHaveBeenCalled();
  });

  it('numbers markers to match the fix list and lets each fix be ticked off', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RoomScanPage />);
    await user.click(await screen.findByRole('button', { name: /Try with Sample Room/ }));

    const markers = screen.getAllByRole('button', { name: /^Finding \d+:/ });
    const fixes = screen.getAllByRole('checkbox', { name: /Mark fixed/ });
    expect(markers).toHaveLength(fixes.length);
    expect(markers[0]).toHaveAccessibleName(/^Finding 1:/);

    await user.click(markers[0]);
    expect(markers[0]).toHaveAttribute('aria-pressed', 'true');

    await user.click(fixes[0]);
    expect(fixes[0]).toBeChecked();
  });
});
