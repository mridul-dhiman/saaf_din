import type { Profile, HourlyForecastPoint } from '../../../types';

export const MOCK_PROFILE: Profile = {
  location: { name: 'Delhi', lat: 28.61, lon: 77.23 },
  members: [
    { id: 'm1', name: 'Arjun', ageGroup: 'adult', sensitivities: [] },
  ],
  commute: {
    mode: 'car_petrol',
    distanceKm: 18,
    departs: '08:30',
    returns: '18:00',
  },
  cookingFuel: 'png',
  hasExhaust: true,
  hasPurifier: true,
  language: 'en',
};

/** A flat 24-hour forecast at 150 µg/m³ PM2.5, used where only relative changes matter. */
export const POINTS_24H: HourlyForecastPoint[] = Array.from({ length: 24 }, (_, h) => ({
  time: `2026-11-24T${String(h).padStart(2, '0')}:00:00Z`,
  hour: h,
  pm2_5: 150,
  pm10: 220,
  us_aqi: 200,
  temperature_2m: 22,
  relative_humidity_2m: 55,
  wind_speed_10m: 6,
}));
