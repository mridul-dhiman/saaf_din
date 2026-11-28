import type { HourlyForecast, HourlyForecastPoint } from '../types';

/**
 * A deterministic 24-hour forecast: polluted mornings and evenings with a cleaner
 * early afternoon, so the window finder always has a best and a worst window.
 */
export function makeForecast(startHour = 6): HourlyForecast {
  const points: HourlyForecastPoint[] = Array.from({ length: 24 }, (_, i) => {
    const hour = (startHour + i) % 24;
    const pm2_5 = hour >= 13 && hour < 16 ? 55 : hour >= 7 && hour < 10 ? 210 : 140;
    return {
      time: `2026-11-29T${String(hour).padStart(2, '0')}:00`,
      hour,
      pm2_5,
      pm10: pm2_5 + 60,
      us_aqi: pm2_5 > 150 ? 260 : pm2_5 > 100 ? 195 : 150,
      temperature_2m: 21,
      relative_humidity_2m: 58,
      wind_speed_10m: 5,
    };
  });
  return { updatedAt: '06:00', source: 'Forecast: Open-Meteo (CAMS)', points };
}
