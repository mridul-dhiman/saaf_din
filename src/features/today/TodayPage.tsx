import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { NavLink } from 'react-router-dom';
import { useProfile } from '../../context/ProfileContext';
import { useLanguage } from '../../i18n';
import { currentForecastProvider } from '../../services/forecast';
import { HourlyForecast } from '../../types';
import { findBestAndWorstWindows } from '../../lib/aqi';
import { AqiBanner } from '../../components/AqiBanner';
import { HourlyStrip } from '../../components/HourlyStrip';
import { EnrichedAction } from '../../lib/impact/rulePlanner';
import { computeDailyTotals } from '../../lib/impact/dailyTotals';
import { ReceiptModal } from '../../components/ReceiptModal';
import { ShareCardModal } from '../../components/ShareCardModal';
import { logger } from '../../services/logger';
import { useDailyPlan } from './useDailyPlan';
import { ActionCard } from './ActionCard';
import { ImpactSummaryCard } from './ImpactSummaryCard';
import { FamilyCard } from './FamilyCard';

export const TodayPage: React.FC = () => {
  const { profile } = useProfile();
  const { t } = useLanguage();
  const [forecast, setForecast] = useState<HourlyForecast | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedActionForReceipt, setSelectedActionForReceipt] = useState<EnrichedAction | null>(
    null,
  );
  const [showFormulaModal, setShowFormulaModal] = useState<boolean>(false);
  const [showShareModal, setShowShareModal] = useState<boolean>(false);

  const { lat, lon } = profile.location;
  const fetchForecast = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await currentForecastProvider.getHourly(lat, lon);
      setForecast(data);
    } catch (err: unknown) {
      logger.error('Failed to load forecast data:', err);
      setError(
        (err instanceof Error && err.message) ||
          'Could not connect to forecast service. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [lat, lon]);

  useEffect(() => {
    fetchForecast();
  }, [fetchForecast]);

  const windowsResult = useMemo(() => {
    if (!forecast || forecast.points.length === 0) {
      return {
        bestWindow: null,
        worstWindow: null,
        canVentilateToday: false,
        advisory: '',
      };
    }
    return findBestAndWorstWindows(forecast.points);
  }, [forecast]);

  const { actions, planSource, toggleAction } = useDailyPlan(profile, forecast, windowsResult);

  const totals = useMemo(
    () => computeDailyTotals(actions, profile.members, forecast?.points ?? null),
    [actions, profile.members, forecast],
  );

  const currentPoint = forecast?.points[0];

  return (
    <div className="flex flex-col gap-space-lg w-full pb-8">
      {/* Loading State */}
      {loading && !forecast && (
        <div className="bg-surface-container-lowest rounded-2xl p-space-xl shadow-sm border border-surface-container flex flex-col items-center justify-center min-h-[300px] text-center gap-space-md">
          <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
          <div className="flex flex-col gap-1">
            <span className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              {t.common.loading}
            </span>
            <span className="font-body-sm text-body-sm text-on-surface-variant">
              {t.banner.forecastSource} · {profile.location.name}
            </span>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && !forecast && (
        <div className="bg-error-container/30 border border-error rounded-2xl p-space-lg shadow-sm flex flex-col gap-space-sm items-start">
          <div className="flex items-center gap-space-sm text-error">
            <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
              error
            </span>
            <span className="font-headline-sm text-headline-sm font-semibold">
              {t.today.forecastUnavailable}
            </span>
          </div>
          <p className="font-body-md text-body-md text-on-surface">{error}</p>
          <button
            onClick={fetchForecast}
            className="mt-2 px-4 py-2 bg-primary text-on-primary rounded-xl font-label-md text-label-md hover:bg-primary-container transition-colors"
          >
            {t.today.retryConnection}
          </button>
        </div>
      )}

      {/* Main Content */}
      {forecast && currentPoint && (
        <>
          {/* Top Banner: Hero AQI, band, weather tiles */}
          <AqiBanner
            currentPoint={currentPoint}
            source={forecast.source}
            updatedAt={forecast.updatedAt}
            advisoryText={windowsResult.advisory}
          />

          {/* 24-Bar Hourly PM2.5 Strip & Ventilation Windows */}
          <HourlyStrip points={forecast.points} windows={windowsResult} />

          {/* 2-Column Grid: Left (Daily Action Plan) vs Right (Impact & Family Sidebar) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
            {/* Left 8 Cols: Interactive Daily Action Plan */}
            <div className="lg:col-span-8 flex flex-col gap-space-md">
              <div className="flex items-center justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-primary text-[24px]"
                  >
                    checklist
                  </span>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                    {t.today.title}
                  </h2>
                  <span
                    className={
                      planSource === 'gemini'
                        ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary font-label-sm text-[11px] font-bold'
                        : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-[11px] font-bold'
                    }
                    aria-live="polite"
                  >
                    <span
                      aria-hidden="true"
                      className={`material-symbols-outlined text-[14px] ${planSource === 'pending' ? 'animate-spin' : ''}`}
                    >
                      {planSource === 'gemini'
                        ? 'auto_awesome'
                        : planSource === 'pending'
                          ? 'progress_activity'
                          : 'rule'}
                    </span>
                    {planSource === 'gemini'
                      ? t.today.plannedByGemini
                      : planSource === 'pending'
                        ? t.today.askingGemini
                        : t.today.ruleBasedPlan}
                  </span>
                </div>
                <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">
                  {totals.completedCount} of {totals.totalCount} {t.today.actionsDone}
                </span>
              </div>

              {/* Action Cards Timeline */}
              <div className="flex flex-col gap-3 relative">
                {/* Connecting subtle vertical track */}
                <div className="hidden sm:block absolute left-[22px] top-6 bottom-6 w-0.5 bg-surface-container-highest z-0"></div>

                {actions.map((act) => (
                  <ActionCard
                    key={act.id}
                    act={act}
                    members={profile.members}
                    onToggle={toggleAction}
                    onOpenReceipt={setSelectedActionForReceipt}
                  />
                ))}
              </div>
            </div>

            {/* Right 4 Cols: Today's Impact & Family Sidebar */}
            <div className="lg:col-span-4 flex flex-col gap-space-md">
              <ImpactSummaryCard
                totals={totals}
                onShowFormula={() => setShowFormulaModal(true)}
                onShare={() => setShowShareModal(true)}
              />

              <FamilyCard members={profile.members} memberSubtotals={totals.memberSubtotals} />

              {/* Consult Assistant Quick Button */}
              <NavLink
                to="/assistant"
                className="w-full bg-primary text-on-primary py-3 px-space-md rounded-xl font-label-md text-label-md flex items-center justify-center gap-2 hover:bg-primary-container transition-colors shadow-sm font-semibold"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                  forum
                </span>
                <span>{t.today.consultAssistant}</span>
              </NavLink>
            </div>
          </div>
        </>
      )}

      {/* Individual Action Impact Receipt Modal */}
      {selectedActionForReceipt && (
        <ReceiptModal
          action={selectedActionForReceipt}
          onClose={() => setSelectedActionForReceipt(null)}
        />
      )}

      {/* General Impact Model Formula Modal */}
      {showFormulaModal && (
        <ReceiptModal action={actions[0]} onClose={() => setShowFormulaModal(false)} />
      )}

      {/* Share Impact Card Modal */}
      {showShareModal && (
        <ShareCardModal
          profile={profile}
          pm25AvoidedUg={totals.totalPm25AvoidedUg}
          co2SavedKg={totals.totalCo2SavedKg}
          cigarettesAvoided={totals.cigarettesAvoided ?? '0'}
          completedActionsCount={totals.completedCount}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};
