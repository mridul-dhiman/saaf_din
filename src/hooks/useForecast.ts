import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentForecastProvider } from '../services/forecast';
import { logger } from '../services/logger';
import { findBestAndWorstWindows, DayWindowsResult } from '../lib/aqi';
import type { HourlyForecast } from '../types';

const NO_WINDOWS: DayWindowsResult = {
  bestWindow: null,
  worstWindow: null,
  canVentilateToday: false,
  advisory: '',
};

export interface ForecastState {
  forecast: HourlyForecast | null;
  /** Best and worst ventilation windows; empty until a forecast has loaded. */
  windows: DayWindowsResult;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Loads the hourly forecast for a location through the ForecastProvider (which falls back
 * to its cache when offline). A reply for an earlier location or request is ignored, so a
 * slow response can't overwrite a newer one. Pass `enabled: false` to skip loading.
 */
export function useForecast(lat: number, lon: number, enabled = true): ForecastState {
  const [forecast, setForecast] = useState<HourlyForecast | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(null);
    try {
      const data = await currentForecastProvider.getHourly(lat, lon);
      if (requestId === latestRequest.current) setForecast(data);
    } catch (err) {
      logger.error('Failed to load forecast data:', err);
      if (requestId === latestRequest.current) {
        setError(
          (err instanceof Error && err.message) ||
            'Could not connect to forecast service. Please try again.',
        );
      }
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [lat, lon]);

  useEffect(() => {
    if (!enabled) {
      latestRequest.current++;
      setForecast(null);
      setLoading(false);
      return;
    }
    load();
  }, [enabled, load]);

  const windows = useMemo(
    () =>
      forecast && forecast.points.length > 0
        ? findBestAndWorstWindows(forecast.points)
        : NO_WINDOWS,
    [forecast],
  );

  return { forecast, windows, loading, error, reload: load };
}
