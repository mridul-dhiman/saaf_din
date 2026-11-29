import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useForecast } from '../useForecast';
import { currentForecastProvider } from '../../services/forecast';
import { makeForecast } from '../../test/forecastFixture';
import type { HourlyForecast } from '../../types';

vi.mock('../../services/forecast');

const getHourly = vi.mocked(currentForecastProvider.getHourly);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useForecast', () => {
  it('loads the forecast and derives the ventilation windows', async () => {
    const { result } = renderHook(() => useForecast(28.6, 77.2));
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.forecast?.points).toHaveLength(24);
    expect(result.current.windows.bestWindow?.startTime).toBe('13:00');
    expect(getHourly).toHaveBeenCalledWith(28.6, 77.2);
  });

  it('reports an error and recovers on reload', async () => {
    getHourly.mockRejectedValueOnce(new Error('Network down'));
    const { result } = renderHook(() => useForecast(28.6, 77.2));

    await waitFor(() => expect(result.current.error).toBe('Network down'));
    expect(result.current.windows.bestWindow).toBeNull();

    await act(() => result.current.reload());
    expect(result.current.error).toBeNull();
    expect(result.current.forecast).not.toBeNull();
  });

  it('ignores a slow reply for a previous location', async () => {
    let resolveOld: (f: HourlyForecast) => void = () => {};
    getHourly.mockReturnValueOnce(new Promise((r) => (resolveOld = r)));
    const newer = makeForecast(10);
    getHourly.mockResolvedValueOnce(newer);

    const { result, rerender } = renderHook(({ lat }) => useForecast(lat, 77.2), {
      initialProps: { lat: 28.6 },
    });
    rerender({ lat: 19.1 });
    await waitFor(() => expect(result.current.forecast).toBe(newer));

    await act(async () => resolveOld(makeForecast(0)));
    expect(result.current.forecast).toBe(newer);
  });

  it('does not fetch while disabled', () => {
    const { result } = renderHook(() => useForecast(28.6, 77.2, false));

    expect(getHourly).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.forecast).toBeNull();
  });
});
