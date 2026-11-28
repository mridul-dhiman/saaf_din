// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { OpenMeteoProvider } from '../openMeteoProvider';

/** Builds 48 hourly timestamps starting at local midnight today, in Open-Meteo's format. */
function hourlyTimes(): string[] {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const next = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  const pad = (h: number) => String(h).padStart(2, '0');
  return [
    ...Array.from({ length: 24 }, (_, h) => `${day}T${pad(h)}:00`),
    ...Array.from({ length: 24 }, (_, h) => `${next}T${pad(h)}:00`),
  ];
}

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as Response;
}

function mockOpenMeteo(pm25: (number | null)[]) {
  const time = hourlyTimes();
  const aq = {
    hourly: {
      time,
      pm2_5: pm25,
      pm10: time.map(() => 200),
      us_aqi: time.map(() => 180.4),
    },
  };
  const weather = {
    hourly: {
      temperature_2m: time.map(() => 21.6),
      relative_humidity_2m: time.map(() => 60),
      wind_speed_10m: time.map(() => 4.2),
    },
  };
  return vi.fn((url: string) =>
    Promise.resolve(jsonResponse(url.includes('air-quality') ? aq : weather)),
  );
}

describe('OpenMeteoProvider.getHourly', () => {
  const provider = new OpenMeteoProvider();

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns 24 rounded hourly points starting from the current hour', async () => {
    const pm = hourlyTimes().map((_, i) => 100 + i + 0.4);
    vi.stubGlobal('fetch', mockOpenMeteo(pm));

    const forecast = await provider.getHourly(28.61, 77.23);

    expect(forecast.points).toHaveLength(24);
    expect(forecast.points[0].us_aqi).toBe(180);
    expect(forecast.points[0].temperature_2m).toBe(22);
    expect(Number.isInteger(forecast.points[0].pm2_5)).toBe(true);
    expect(forecast.source).toContain('Open-Meteo');
  });

  it('keeps missing hours as null instead of inventing a value', async () => {
    const pm = hourlyTimes().map(() => null);
    vi.stubGlobal('fetch', mockOpenMeteo(pm));

    const forecast = await provider.getHourly(28.61, 77.23);

    expect(forecast.points.every((p) => p.pm2_5 === null)).toBe(true);
  });

  it('caches a successful forecast and serves it, labelled as cached, when the network fails', async () => {
    vi.stubGlobal('fetch', mockOpenMeteo(hourlyTimes().map(() => 90)));
    const fresh = await provider.getHourly(28.61, 77.23);

    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );
    const cached = await provider.getHourly(28.61, 77.23);

    expect(cached.points).toEqual(fresh.points);
    expect(cached.source).toContain('cached at');
  });

  it('falls back to the last forecast from any location when this location has no cache', async () => {
    vi.stubGlobal('fetch', mockOpenMeteo(hourlyTimes().map(() => 90)));
    await provider.getHourly(19.07, 72.88);

    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );
    const cached = await provider.getHourly(28.61, 77.23);

    expect(cached.source).toContain('cached at');
  });

  it('throws when the API errors and nothing is cached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({}, false, 503))),
    );

    await expect(provider.getHourly(28.61, 77.23)).rejects.toThrow(/503/);
  });
});

describe('OpenMeteoProvider.searchPlaces', () => {
  const provider = new OpenMeteoProvider();

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ignores queries shorter than two characters without calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await provider.searchPlaces(' a ')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps geocoding results to places and URL-encodes the query', async () => {
    const fetchMock = vi.fn((_url: string) =>
      Promise.resolve(
        jsonResponse({
          results: [
            {
              id: 1,
              name: 'New Delhi',
              admin1: 'Delhi',
              country: 'India',
              latitude: 28.63,
              longitude: 77.21,
              population: 999,
            },
          ],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const places = await provider.searchPlaces('New Delhi');

    expect(places).toEqual([
      {
        id: 1,
        name: 'New Delhi',
        admin1: 'Delhi',
        country: 'India',
        latitude: 28.63,
        longitude: 77.21,
      },
    ]);
    expect(String(fetchMock.mock.calls[0][0])).toContain('name=New%20Delhi');
  });

  it('returns an empty list when the geocoder fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );

    expect(await provider.searchPlaces('Delhi')).toEqual([]);
  });
});
