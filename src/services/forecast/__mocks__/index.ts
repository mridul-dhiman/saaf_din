import { vi } from 'vitest';
import { makeForecast } from '../../../test/forecastFixture';
import type { ForecastProvider } from '../types';

export * from '../types';

export const currentForecastProvider: ForecastProvider = {
  getHourly: vi.fn(async () => makeForecast()),
  searchPlaces: vi.fn(async () => [
    {
      id: 1,
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      latitude: 28.63,
      longitude: 77.21,
    },
  ]),
};
export const openMeteoProvider = currentForecastProvider;
