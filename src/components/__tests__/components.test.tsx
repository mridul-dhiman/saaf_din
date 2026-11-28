import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { AqiBadge } from '../AqiBadge';
import { StatPill } from '../StatPill';
import { ReceiptModal } from '../ReceiptModal';

vi.mock('../../services/firebase');

describe('AqiBadge', () => {
  it('shows the value and band label', async () => {
    renderWithProviders(<AqiBadge aqi={42} />);

    expect(await screen.findByText('42')).toBeInTheDocument();
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('shows "no data" instead of a number when the AQI is missing', async () => {
    renderWithProviders(<AqiBadge aqi={null} />);

    expect(await screen.findByText(/no data/i)).toBeInTheDocument();
  });
});

describe('StatPill', () => {
  it('renders as static text without a click handler', async () => {
    renderWithProviders(<StatPill value={12} unit="µg" icon="filter_alt" />);

    expect(await screen.findByText('12 µg')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders as a button with a click handler and hides the icon ligature', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<StatPill value={3} unit="kg" icon="eco" onClick={onClick} />);

    const button = await screen.findByRole('button', { name: '3 kg' });
    await user.click(button);

    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('ReceiptModal', () => {
  it('is an accessible dialog that closes on Escape and on the close button', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<ReceiptModal formulaOnly onClose={onClose} />);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName();

    await user.keyboard('{Escape}');
    await user.click(screen.getAllByRole('button', { name: /close/i })[0]);

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing without an action unless formula-only', async () => {
    renderWithProviders(<ReceiptModal action={null} onClose={() => {}} />);

    await screen.findByText((_, el) => el?.tagName === 'BODY');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
