import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../i18n';
import { currentForecastProvider, Place } from '../../services/forecast';
import { getAqiBand } from '../../lib/aqi';
import { logger } from '../../services/logger';

interface LocationStepProps {
  locationName: string;
  lat: number;
  lon: number;
  setLocationName: (name: string) => void;
  setLat: (lat: number) => void;
  setLon: (lon: number) => void;
  onNext: () => void;
}

export const LocationStep: React.FC<LocationStepProps> = ({
  locationName,
  lat,
  lon,
  setLocationName,
  setLat,
  setLon,
  onNext,
}) => {
  const { t } = useLanguage();
  const [searchResults, setSearchResults] = useState<Place[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [previewAqi, setPreviewAqi] = useState<number | null>(null);

  // Fetch AQI preview for selected location
  useEffect(() => {
    let active = true;
    currentForecastProvider
      .getHourly(lat, lon)
      .then((f) => {
        if (active && f.points.length > 0) {
          setPreviewAqi(f.points[0].us_aqi);
        }
      })
      .catch((e) => logger.warn('Preview AQI fetch failed:', e));
    return () => {
      active = false;
    };
  }, [lat, lon]);

  // City Search Handler
  const handleSearch = async (val: string) => {
    setLocationName(val);
    if (val.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const places = await currentForecastProvider.searchPlaces(val);
      setSearchResults(places);
    } catch (e) {
      logger.warn(e);
    } finally {
      setIsSearching(false);
    }
  };

  const selectPlace = (place: Place) => {
    const fullName = `${place.name}${place.admin1 ? `, ${place.admin1}` : ''}`;
    setLocationName(fullName);
    setLat(place.latitude);
    setLon(place.longitude);
    setSearchResults([]);
  };

  // Quick City Presets
  const quickCities = [
    { name: 'Delhi NCR', lat: 28.61, lon: 77.23 },
    { name: 'Mumbai', lat: 19.07, lon: 72.87 },
    { name: 'Bengaluru', lat: 12.97, lon: 77.59 },
    { name: 'Kolkata', lat: 22.57, lon: 88.36 },
    { name: 'Lucknow', lat: 26.84, lon: 80.94 },
    { name: 'Patna', lat: 25.59, lon: 85.13 },
  ];

  // Geolocation Handler
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
        setLocationName(
          `Current Location (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
        );
      },
      (err) => {
        logger.warn('Geolocation error:', err);
        alert('Could not determine location. Please search manually.');
      },
    );
  };

  const previewBand = previewAqi !== null ? getAqiBand(previewAqi) : null;

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-space-md lg:p-space-lg shadow-sm border border-surface-container flex flex-col gap-space-lg">
      <div>
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          {t.onboarding.step1Title}
        </h2>
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          {t.onboarding.step1Desc}
        </p>
      </div>

      {/* Search Input & GPS button */}
      <div className="flex flex-col gap-2 relative">
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className="material-symbols-outlined absolute left-3.5 text-outline text-[20px] pointer-events-none"
          >
            search
          </span>
          <input
            type="text"
            aria-label="Search for your city or neighbourhood"
            value={locationName}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder={t.onboarding.searchPlaceholder}
            className="w-full pl-11 pr-24 py-3 rounded-xl bg-surface-container-low border border-surface-container text-on-surface font-body-md text-body-md focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            className="absolute right-2 px-2.5 py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high transition-colors text-label-sm font-semibold flex items-center gap-1 cursor-pointer"
            title="Use my current GPS location"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-primary">
              my_location
            </span>
            <span>{t.onboarding.gpsButton}</span>
          </button>
        </div>

        {/* Autocomplete Dropdown */}
        {searchResults.length > 0 && (
          <div className="absolute top-14 left-0 right-0 z-30 bg-surface-container-lowest rounded-xl shadow-lg border border-surface-container p-1 max-h-60 overflow-y-auto">
            {searchResults.map((place) => (
              <button
                key={`${place.id}-${place.latitude}`}
                type="button"
                onClick={() => selectPlace(place)}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-surface-container text-on-surface font-body-sm text-body-sm flex items-center justify-between"
              >
                <span className="font-semibold">{place.name}</span>
                <span className="text-outline text-[12px]">
                  {place.admin1 ? `${place.admin1}, ` : ''}
                  {place.country || ''}
                </span>
              </button>
            ))}
          </div>
        )}
        {isSearching && (
          <span className="text-[11px] text-outline px-1">Searching geocoding database…</span>
        )}
      </div>

      {/* Quick City Chips */}
      <div className="flex flex-col gap-1.5">
        <span className="font-label-sm text-label-sm text-on-surface-variant font-semibold">
          {t.onboarding.popularCities}:
        </span>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          {quickCities.map((city) => (
            <button
              key={city.name}
              type="button"
              onClick={() => {
                setLocationName(city.name);
                setLat(city.lat);
                setLon(city.lon);
              }}
              className={`shrink-0 px-3 py-1.5 rounded-full font-label-md text-label-md transition-colors ${
                locationName.includes(city.name)
                  ? 'bg-primary text-on-primary font-bold shadow-sm'
                  : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
              }`}
            >
              {city.name}
            </button>
          ))}
        </div>
      </div>

      {/* Atmospheric Snapshot Preview Card */}
      <div className="rounded-xl bg-surface-container-low p-space-md flex items-center justify-between border border-surface-container">
        <div className="flex items-center gap-space-sm">
          <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary">
            <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
              location_on
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-headline-sm text-[16px] text-on-surface font-bold">
              {locationName}
            </span>
            <span className="font-body-sm text-[12px] text-on-surface-variant">
              Lat: {lat.toFixed(2)}, Lon: {lon.toFixed(2)} · Open-Meteo Grid (10 km)
            </span>
          </div>
        </div>

        {previewAqi !== null && previewBand && (
          <div className="flex flex-col items-end text-right">
            <div className="flex items-baseline gap-1">
              <span className="font-headline-sm text-headline-sm text-error font-extrabold">
                {previewAqi}
              </span>
              <span className="font-label-sm text-label-sm text-on-surface-variant font-semibold">
                {t.banner.usAqi}
              </span>
            </div>
            <span className="font-label-sm text-[11px] font-bold text-error">
              {previewBand.shortLabel}
            </span>
          </div>
        )}
      </div>

      {/* Navigation Button */}
      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={onNext}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-label-md text-label-md font-semibold flex items-center gap-2 hover:bg-primary-container transition-colors shadow-sm"
        >
          <span>{t.common.continue}</span>
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
            arrow_forward
          </span>
        </button>
      </div>
    </div>
  );
};
