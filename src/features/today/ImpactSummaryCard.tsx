import React from 'react';
import { useLanguage } from '../../i18n';
import type { DailyTotals } from '../../lib/impact/dailyTotals';

interface ImpactSummaryCardProps {
  totals: DailyTotals;
  onShowFormula: () => void;
  onShare: () => void;
}

/** Today's computed impact totals, completion ring and share button. */
export const ImpactSummaryCard: React.FC<ImpactSummaryCardProps> = ({
  totals,
  onShowFormula,
  onShare,
}) => {
  const { t } = useLanguage();

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-space-md shadow-sm border border-surface-container flex flex-col gap-space-md">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span aria-hidden="true" className="material-symbols-outlined text-secondary text-[20px]">
            eco
          </span>
          <span className="font-headline-sm text-headline-sm text-on-surface font-semibold">
            {t.today.todaysImpact}
          </span>
        </div>
        <button
          type="button"
          onClick={onShowFormula}
          className="font-label-sm text-label-sm text-secondary hover:underline cursor-pointer font-semibold"
        >
          {t.today.howCalculated}
        </button>
      </div>

      {/* Metric Tiles (Hidden if no action qualifies or all values 0) */}
      {totals.qualifyingCount > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {totals.totalPm25AvoidedUg > 0 && (
            <div className="bg-surface-container-low rounded-xl p-2.5 flex flex-col items-center text-center">
              <span className="font-headline-sm text-[17px] text-primary font-bold">
                {totals.totalPm25AvoidedUg} µg
              </span>
              <span className="font-label-sm text-[10px] text-on-surface-variant mt-0.5 leading-tight">
                {t.today.pm25Avoided}
              </span>
            </div>
          )}

          {totals.totalCo2SavedKg > 0 && (
            <div className="bg-surface-container-low rounded-xl p-2.5 flex flex-col items-center text-center">
              <span className="font-headline-sm text-[17px] text-primary font-bold">
                {totals.totalCo2SavedKg} kg
              </span>
              <span className="font-label-sm text-[10px] text-on-surface-variant mt-0.5 leading-tight">
                {t.today.co2Saved}
              </span>
            </div>
          )}

          {totals.cigarettesAvoided !== null && totals.cigarettesAvoided !== '0' && (
            <div className="bg-surface-container-low rounded-xl p-2.5 flex flex-col items-center text-center">
              <span className="font-headline-sm text-[17px] text-secondary font-bold">
                {totals.cigarettesAvoided}
              </span>
              <span className="font-label-sm text-[10px] text-on-surface-variant mt-0.5 leading-tight">
                {t.today.cigsAvoided}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Progress Ring and Summary */}
      <div className="flex items-center justify-between pt-2 border-t border-surface-container">
        <div className="flex flex-col">
          <span className="font-headline-sm text-[16px] text-on-surface font-bold">
            {totals.completedCount} of {totals.totalCount}
          </span>
          <span className="font-body-sm text-[12px] text-on-surface-variant">
            {t.today.actionsDone}
          </span>
        </div>

        <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle
              className="text-surface-container-highest"
              cx="50"
              cy="50"
              fill="none"
              r="40"
              stroke="currentColor"
              strokeWidth="10"
            />
            <circle
              className="text-secondary transition-all duration-500"
              cx="50"
              cy="50"
              fill="none"
              r="40"
              stroke="currentColor"
              strokeDasharray="251.2"
              strokeDashoffset={251.2 - (251.2 * totals.completionPercentage) / 100}
              strokeLinecap="round"
              strokeWidth="10"
            />
          </svg>
          <span className="font-label-md text-[12px] text-secondary font-bold absolute">
            {totals.completionPercentage}%
          </span>
        </div>
      </div>

      {/* Share Daily Impact Card CTA */}
      <button
        type="button"
        onClick={onShare}
        className="w-full mt-1 py-2 px-3 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-label-md font-semibold flex items-center justify-center gap-1.5 transition-colors border border-surface-container"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
          share
        </span>
        <span>{t.today.shareCard}</span>
      </button>
    </div>
  );
};
