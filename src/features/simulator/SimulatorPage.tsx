import React, { useState, useEffect, useMemo } from 'react';
import { useProfile } from '../../context/ProfileContext';
import { useLanguage } from '../../i18n';
import { currentForecastProvider } from '../../services/forecast';
import { HourlyForecastPoint } from '../../types';
import {
  computeSimulationScenario,
  buildSimulatorAction,
  simulatorActionId,
  computeActionImpact,
  makePm25Lookup,
  ScenarioActivity,
} from '../../lib/impact';
import {
  addCustomPlanAction,
  loadCustomPlanActions,
  removeCustomPlanAction,
} from '../../services/customPlan';
import { ReceiptModal } from '../../components/ReceiptModal';
import { logger } from '../../services/logger';

export const SimulatorPage: React.FC = () => {
  const { profile } = useProfile();
  const { t } = useLanguage();
  const [forecastPoints, setForecastPoints] = useState<HourlyForecastPoint[]>([]);

  // Selectors State
  const [activity, setActivity] = useState<ScenarioActivity>('commute');
  const [timeSlot, setTimeSlot] = useState<string>('08:30'); // "08:30", "14:00", "18:00"
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    profile.members[0]?.id || 'default',
  );

  const [addedIds, setAddedIds] = useState<Set<string>>(
    () => new Set(loadCustomPlanActions().map((a) => a.id)),
  );
  const [showFormulaModal, setShowFormulaModal] = useState<boolean>(false);

  useEffect(() => {
    currentForecastProvider
      .getHourly(profile.location.lat, profile.location.lon)
      .then((f) => {
        setForecastPoints(f.points);
      })
      .catch((e) => logger.warn(e));
  }, [profile.location.lat, profile.location.lon]);

  // Pure Deterministic Impact Model Calculation
  const simulationResults = useMemo(() => {
    return computeSimulationScenario(profile, forecastPoints, {
      activity,
      timeSlot,
      selectedMemberId,
    });
  }, [profile, forecastPoints, activity, timeSlot, selectedMemberId]);

  const selections = { activity, timeSlot, selectedMemberId };
  const scenarioActionId = simulatorActionId(selections);
  const addedToPlan = addedIds.has(scenarioActionId);
  const plannedAction = buildSimulatorAction(profile, selections, simulationResults);

  // Adding waits for the forecast so the saved action's receipt has its µg figures.
  // Removing an already-added action is always allowed.
  const canAdd = plannedAction !== null && forecastPoints.length > 0;

  const toggleAddToPlan = () => {
    const next = new Set(addedIds);
    if (addedToPlan) {
      removeCustomPlanAction(scenarioActionId);
      next.delete(scenarioActionId);
    } else if (canAdd && plannedAction) {
      // The plan card's receipt comes from the impact model, like every other action.
      const impact = computeActionImpact(plannedAction, profile, makePm25Lookup(forecastPoints));
      addCustomPlanAction({ ...plannedAction, impact });
      next.add(scenarioActionId);
    }
    setAddedIds(next);
  };

  return (
    <div className="flex flex-col gap-space-lg w-full pb-32 lg:pb-16">
      {/* Top Header Card */}
      <div className="bg-surface-container-lowest rounded-2xl p-space-md lg:p-space-lg shadow-sm border border-surface-container flex flex-col gap-space-sm">
        <div className="flex items-center gap-space-sm">
          <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center">
            <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
              tune
            </span>
          </div>
          <div className="flex flex-col">
            <h1 className="font-headline-md text-headline-sm lg:text-headline-md text-on-surface font-bold">
              {t.simulator.title}
            </h1>
            <span className="font-body-sm text-body-sm text-on-surface-variant">
              {t.simulator.subtitle}
            </span>
          </div>
        </div>

        {/* 3 Interactive Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-sm pt-4 border-t border-surface-container">
          {/* Selector 1: Activity */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="sim-1-routine-activity"
              className="font-label-sm text-[11px] text-on-surface-variant uppercase font-bold tracking-wider"
            >
              1. Routine Activity
            </label>
            <select
              id="sim-1-routine-activity"
              value={activity}
              onChange={(e) => setActivity(e.target.value as ScenarioActivity)}
              className="px-3 py-2.5 rounded-xl bg-surface-container-low border border-surface-container text-on-surface font-label-md text-label-md focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="commute">{t.simulator.activityCommute}</option>
              <option value="exercise">{t.simulator.activityExercise}</option>
              <option value="ventilation">{t.simulator.activityVentilation}</option>
            </select>
          </div>

          {/* Selector 2: Time Slot */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="sim-2-time-of-day"
                className="font-label-sm text-[11px] text-on-surface-variant uppercase font-bold tracking-wider"
              >
                2. Time of Day
              </label>
              <span className="text-[11px] text-outline font-medium">
                {simulationResults.durationLabel}
              </span>
            </div>
            <select
              id="sim-2-time-of-day"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-surface-container-low border border-surface-container text-on-surface font-label-md text-label-md focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="08:30">08:30 AM (Morning Traffic Peak)</option>
              <option value="14:00">02:00 PM (Afternoon Dispersal Window)</option>
              <option value="18:00">06:00 PM (Evening Rush Peak)</option>
            </select>
          </div>

          {/* Selector 3: Family Member */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="sim-3-family-member"
              className="font-label-sm text-[11px] text-on-surface-variant uppercase font-bold tracking-wider"
            >
              3. Family Member
            </label>
            <select
              id="sim-3-family-member"
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-surface-container-low border border-surface-container text-on-surface font-label-md text-label-md focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              {profile.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.ageGroup}
                  {m.sensitivities.length > 0 ? ` · ${m.sensitivities.join(', ')}` : ''})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-lg items-stretch">
        {/* Left Panel: Baseline / Usual Routine */}
        <div className="bg-surface-container-lowest rounded-2xl p-space-md lg:p-space-lg shadow-sm border border-error/30 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-error"></div>

          <div>
            <div className="flex items-center justify-between mb-space-sm pt-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-error-container text-error flex items-center justify-center font-bold text-[14px]">
                  ✕
                </div>
                <div>
                  <h3 className="font-headline-sm text-[17px] text-on-surface font-bold">
                    {t.simulator.usualRoutine}
                  </h3>
                  <span className="font-label-sm text-[11px] text-error font-semibold">
                    {t.simulator.baselineExposure}
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-[11px] font-semibold uppercase">
                {t.simulator.baseline}
              </span>
            </div>

            {/* Matrix */}
            <div className="bg-surface-container-low rounded-xl p-3 flex flex-col gap-1.5 mb-space-md border border-surface-container">
              <div className="flex items-center justify-between text-body-sm text-[13px]">
                <span className="text-on-surface-variant">{t.simulator.modeActivity}</span>
                <span className="font-semibold text-on-surface">
                  {simulationResults.baseline.title}
                </span>
              </div>
              <div className="flex items-center justify-between text-body-sm text-[13px]">
                <span className="text-on-surface-variant">{t.simulator.environment}</span>
                <span className="font-semibold text-on-surface">
                  {simulationResults.baseline.envLabel}
                </span>
              </div>
              <div className="flex items-center justify-between text-body-sm text-[13px]">
                <span className="text-on-surface-variant">{t.simulator.filtration}</span>
                <span className="font-semibold text-error">
                  {simulationResults.baseline.maskLabel}
                </span>
              </div>
            </div>

            {/* Baseline Metrics */}
            <div className="flex flex-col gap-space-sm">
              <div className="flex items-baseline justify-between">
                <span className="font-label-md text-label-md text-on-surface-variant font-medium">
                  {t.simulator.inhaledDose}
                </span>
                <span className="font-headline-sm text-headline-sm text-error font-bold">
                  {simulationResults.baseline.inhaledUg !== null
                    ? `${simulationResults.baseline.inhaledUg} µg`
                    : ''}
                </span>
              </div>
              <div className="w-full bg-surface-container-highest h-2 rounded-full overflow-hidden">
                <div
                  className="bg-error h-full rounded-full transition-all"
                  style={{
                    width: simulationResults.baseline.inhaledUg !== null ? '100%' : '0%',
                  }}
                ></div>
              </div>

              {simulationResults.baseline.co2Kg !== null && (
                <div className="flex items-baseline justify-between pt-2 border-t border-surface-container">
                  <span className="font-label-md text-label-md text-on-surface-variant font-medium">
                    {t.simulator.tripCo2Footprint}
                  </span>
                  <span className="font-headline-sm text-[16px] text-on-surface font-bold">
                    {simulationResults.baseline.co2Kg} kg CO₂
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Panel: Clean Alternative */}
        <div className="bg-surface-container-lowest rounded-2xl p-space-md lg:p-space-lg shadow-sm border border-secondary/40 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-secondary"></div>

          <div>
            <div className="flex items-center justify-between mb-space-sm pt-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-secondary-container/50 text-secondary flex items-center justify-center font-bold text-[14px]">
                  ✓
                </div>
                <div>
                  <h3 className="font-headline-sm text-[17px] text-on-surface font-bold">
                    {t.simulator.alternativeScenario}
                  </h3>
                  <span className="font-label-sm text-[11px] text-secondary font-semibold">
                    {t.simulator.targetChoice}
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-secondary-container/30 text-on-secondary-container font-label-sm text-[11px] font-bold uppercase">
                {t.simulator.optimized}
              </span>
            </div>

            {/* Matrix */}
            <div className="bg-surface-container-low rounded-xl p-3 flex flex-col gap-1.5 mb-space-md border border-surface-container">
              <div className="flex items-center justify-between text-body-sm text-[13px]">
                <span className="text-on-surface-variant">{t.simulator.modeActivity}</span>
                <span className="font-semibold text-on-surface">
                  {simulationResults.alternative.title}
                </span>
              </div>
              <div className="flex items-center justify-between text-body-sm text-[13px]">
                <span className="text-on-surface-variant">{t.simulator.environment}</span>
                <span className="font-semibold text-on-surface">
                  {simulationResults.alternative.envLabel}
                </span>
              </div>
              <div className="flex items-center justify-between text-body-sm text-[13px]">
                <span className="text-on-surface-variant">{t.simulator.filtration}</span>
                <span className="font-semibold text-secondary">
                  {simulationResults.alternative.maskLabel}
                </span>
              </div>
            </div>

            {/* Alternative Metrics */}
            <div className="flex flex-col gap-space-sm">
              <div className="flex items-baseline justify-between">
                <span className="font-label-md text-label-md text-on-surface-variant font-medium">
                  {t.simulator.inhaledDose}
                </span>
                <span className="font-headline-sm text-headline-sm text-primary font-bold">
                  {simulationResults.alternative.inhaledUg !== null
                    ? `${simulationResults.alternative.inhaledUg} µg`
                    : ''}
                </span>
              </div>
              <div className="w-full bg-surface-container-highest h-2 rounded-full overflow-hidden">
                <div
                  className="bg-primary h-full rounded-full transition-all"
                  style={{
                    width:
                      simulationResults.alternative.inhaledUg !== null &&
                      simulationResults.baseline.inhaledUg !== null &&
                      simulationResults.baseline.inhaledUg > 0
                        ? `${Math.max(10, Math.min(100, Math.round((simulationResults.alternative.inhaledUg / simulationResults.baseline.inhaledUg) * 100)))}%`
                        : '0%',
                  }}
                ></div>
              </div>

              {simulationResults.alternative.co2Kg !== null && (
                <div className="flex items-baseline justify-between pt-2 border-t border-surface-container">
                  <span className="font-label-md text-label-md text-on-surface-variant font-medium">
                    {t.simulator.tripCo2Footprint}
                  </span>
                  <span className="font-headline-sm text-[16px] text-secondary font-bold">
                    {simulationResults.alternative.co2Kg} kg CO₂
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Decision Verdict Card (Single Action Button) */}
      <div className="bg-primary text-on-primary rounded-2xl p-space-md lg:p-space-lg shadow-xl flex flex-col md:flex-row items-center justify-between gap-space-md">
        <div className="flex items-start gap-space-sm">
          <div className="w-11 h-11 rounded-xl bg-primary-container text-secondary-fixed flex items-center justify-center shrink-0 mt-0.5">
            <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
              insights
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-label-md text-label-md text-primary-fixed uppercase tracking-wider font-semibold">
              {t.simulator.verdictTitle}
            </span>
            <p className="font-body-md text-body-md text-white font-medium mt-0.5 max-w-2xl leading-snug">
              {simulationResults.verdict}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-sm shrink-0 w-full md:w-auto justify-end">
          <button
            type="button"
            onClick={toggleAddToPlan}
            disabled={!addedToPlan && !canAdd}
            aria-pressed={addedToPlan}
            className={`w-full md:w-auto px-5 py-2.5 rounded-xl font-label-md text-label-md font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              addedToPlan
                ? 'bg-secondary-fixed text-on-secondary-fixed'
                : 'bg-surface-container-lowest text-primary hover:bg-surface-container'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              {addedToPlan ? 'check' : 'add_circle'}
            </span>
            <span>{addedToPlan ? t.simulator.addedToPlan : t.simulator.addToPlan}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Explainer Link */}
      <div className="flex items-center justify-between text-outline text-[12px] px-2">
        <button
          type="button"
          onClick={() => setShowFormulaModal(true)}
          className="flex items-center gap-1 text-secondary hover:underline font-semibold cursor-pointer"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
            help_outline
          </span>
          <span>{t.simulator.howCalculatedLink}</span>
        </button>
        <span>{t.simulator.screeningModelTag}</span>
      </div>

      {/* Mathematical Audit Modal */}
      {showFormulaModal && (
        <ReceiptModal
          formulaOnly
          title={t.receipt.howWeCalculateImpact}
          onClose={() => setShowFormulaModal(false)}
        />
      )}
    </div>
  );
};
