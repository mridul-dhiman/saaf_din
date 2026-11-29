import React from 'react';
import { useLanguage } from '../../i18n';
import type { TravelMode, CookingFuel, CookingTimeRange } from '../../types';

/** Commute, kitchen and school-run answers collected in onboarding step 3. */
export interface HabitsState {
  commuteMode: TravelMode;
  commuteDistance: number;
  departs: string;
  returns: string;
  cookingFuel: CookingFuel;
  hasExhaust: boolean;
  hasPurifier: boolean;
  cookingTimes: CookingTimeRange[];
  hasSchoolRun: boolean;
  schoolRunTime: string;
  schoolRunDistance: number;
}

interface HabitsStepProps {
  habits: HabitsState;
  update: (patch: Partial<HabitsState>) => void;
  onBack: () => void;
  onSave: () => void;
}

export const HabitsStep: React.FC<HabitsStepProps> = ({ habits, update, onBack, onSave }) => {
  const { t } = useLanguage();
  const f = t.onboardingForm;

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-space-md lg:p-space-lg shadow-sm border border-surface-container flex flex-col gap-space-lg">
      <div>
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          {t.onboarding.step3Title}
        </h2>
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          {t.onboarding.step3Desc}
        </p>
      </div>

      {/* Commute Section */}
      <div className="flex flex-col gap-space-sm border-b border-surface-container pb-space-md">
        <span className="font-label-md text-label-md text-primary font-bold uppercase tracking-wider">
          {f.commuteHeading}
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="onb-commute-mode"
              className="text-[12px] text-on-surface-variant font-medium"
            >
              {f.commuteMode}
            </label>
            <select
              id="onb-commute-mode"
              value={habits.commuteMode}
              onChange={(e) => update({ commuteMode: e.target.value as TravelMode })}
              className="px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
            >
              {(Object.keys(f.travelModes) as TravelMode[]).map((mode) => (
                <option key={mode} value={mode}>
                  {f.travelModes[mode as keyof typeof f.travelModes]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="onb-one-way-distance-km"
              className="text-[12px] text-on-surface-variant font-medium"
            >
              {f.oneWayDistance}
            </label>
            <input
              id="onb-one-way-distance-km"
              type="number"
              min="1"
              max="100"
              value={habits.commuteDistance}
              onChange={(e) => update({ commuteDistance: Number(e.target.value) })}
              className="px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="onb-morning-departure"
              className="text-[12px] text-on-surface-variant font-medium"
            >
              {f.morningDeparture}
            </label>
            <input
              id="onb-morning-departure"
              type="time"
              value={habits.departs}
              onChange={(e) => update({ departs: e.target.value })}
              className="px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="onb-evening-return"
              className="text-[12px] text-on-surface-variant font-medium"
            >
              {f.eveningReturn}
            </label>
            <input
              id="onb-evening-return"
              type="time"
              value={habits.returns}
              onChange={(e) => update({ returns: e.target.value })}
              className="px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
            />
          </div>
        </div>
      </div>

      {/* Kitchen & Air Cleaning Setup */}
      <div className="flex flex-col gap-space-sm">
        <span className="font-label-md text-label-md text-primary font-bold uppercase tracking-wider">
          {f.indoorHeading}
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
          <div className="flex flex-col gap-1 sm:col-span-2">
            <label
              htmlFor="onb-primary-cooking-fuel"
              className="text-[12px] text-on-surface-variant font-medium"
            >
              {f.cookingFuel}
            </label>
            <select
              id="onb-primary-cooking-fuel"
              value={habits.cookingFuel}
              onChange={(e) => update({ cookingFuel: e.target.value as CookingFuel })}
              className="px-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
            >
              {(Object.keys(f.fuels) as CookingFuel[]).map((fuel) => (
                <option key={fuel} value={fuel}>
                  {f.fuels[fuel]}
                </option>
              ))}
            </select>
          </div>

          {/* Exhaust Fan Toggle */}
          <label className="p-space-sm rounded-xl bg-surface-container-low border border-surface-container flex items-center justify-between cursor-pointer">
            <div className="flex flex-col">
              <span className="font-label-md text-label-md text-on-surface font-bold">
                {f.exhaustFan}
              </span>
              <span className="text-[11px] text-on-surface-variant">{f.exhaustHint}</span>
            </div>
            <input
              type="checkbox"
              checked={habits.hasExhaust}
              onChange={(e) => update({ hasExhaust: e.target.checked })}
              className="w-5 h-5 rounded text-primary accent-primary cursor-pointer"
            />
          </label>

          {/* Purifier Toggle */}
          <label className="p-space-sm rounded-xl bg-surface-container-low border border-surface-container flex items-center justify-between cursor-pointer">
            <div className="flex flex-col">
              <span className="font-label-md text-label-md text-on-surface font-bold">
                {f.purifier}
              </span>
              <span className="text-[11px] text-on-surface-variant">{f.purifierHint}</span>
            </div>
            <input
              type="checkbox"
              checked={habits.hasPurifier}
              onChange={(e) => update({ hasPurifier: e.target.checked })}
              className="w-5 h-5 rounded text-primary accent-primary cursor-pointer"
            />
          </label>
        </div>

        {/* Cooking Times Ranges */}
        <div className="flex flex-col gap-2 pt-2 border-t border-surface-container">
          <label
            htmlFor="onb-daily-cooking-hours-used-to-schedule-kit"
            className="text-[12px] text-on-surface-variant font-medium"
          >
            {f.cookingHours}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container flex flex-col gap-1.5">
              <span className="text-[11px] font-bold text-on-surface">{f.morningCooking}</span>
              <div className="flex items-center gap-2">
                <input
                  id="onb-daily-cooking-hours-used-to-schedule-kit"
                  type="time"
                  aria-label={f.cookingStartAria.replace('{meal}', f.morningCooking)}
                  value={habits.cookingTimes[0]?.start || '07:30'}
                  onChange={(e) => {
                    const next = [...habits.cookingTimes];
                    next[0] = { start: e.target.value, end: next[0]?.end || '08:30' };
                    update({ cookingTimes: next });
                  }}
                  className="flex-1 px-2 py-1 rounded-lg bg-surface-container-lowest border border-surface-container text-on-surface text-[12px]"
                />
                <span className="text-outline text-[12px]">{f.to}</span>
                <input
                  type="time"
                  aria-label={f.cookingEndAria.replace('{meal}', f.morningCooking)}
                  value={habits.cookingTimes[0]?.end || '08:30'}
                  onChange={(e) => {
                    const next = [...habits.cookingTimes];
                    next[0] = { start: next[0]?.start || '07:30', end: e.target.value };
                    update({ cookingTimes: next });
                  }}
                  className="flex-1 px-2 py-1 rounded-lg bg-surface-container-lowest border border-surface-container text-on-surface text-[12px]"
                />
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container flex flex-col gap-1.5">
              <span className="text-[11px] font-bold text-on-surface">{f.eveningCooking}</span>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  aria-label={f.cookingStartAria.replace('{meal}', f.eveningCooking)}
                  value={habits.cookingTimes[1]?.start || '19:30'}
                  onChange={(e) => {
                    const next = [...habits.cookingTimes];
                    next[1] = { start: e.target.value, end: next[1]?.end || '20:30' };
                    update({ cookingTimes: next });
                  }}
                  className="flex-1 px-2 py-1 rounded-lg bg-surface-container-lowest border border-surface-container text-on-surface text-[12px]"
                />
                <span className="text-outline text-[12px]">{f.to}</span>
                <input
                  type="time"
                  aria-label={f.cookingEndAria.replace('{meal}', f.eveningCooking)}
                  value={habits.cookingTimes[1]?.end || '20:30'}
                  onChange={(e) => {
                    const next = [...habits.cookingTimes];
                    next[1] = { start: next[1]?.start || '19:30', end: e.target.value };
                    update({ cookingTimes: next });
                  }}
                  className="flex-1 px-2 py-1 rounded-lg bg-surface-container-lowest border border-surface-container text-on-surface text-[12px]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Optional School Run */}
        <div className="flex flex-col gap-2 pt-2 border-t border-surface-container">
          <label className="flex items-center gap-2 cursor-pointer text-[12px] font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={habits.hasSchoolRun}
              onChange={(e) => update({ hasSchoolRun: e.target.checked })}
              className="w-4 h-4 rounded text-primary accent-primary cursor-pointer"
            />
            <span>{f.schoolRun}</span>
          </label>

          {habits.hasSchoolRun && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-surface-container-low rounded-xl border border-surface-container">
              <div>
                <label htmlFor="onb-drop-off-time" className="text-[11px] text-outline">
                  {f.dropOffTime}
                </label>
                <input
                  id="onb-drop-off-time"
                  type="time"
                  value={habits.schoolRunTime}
                  onChange={(e) => update({ schoolRunTime: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-surface-container text-on-surface text-body-sm"
                />
              </div>
              <div>
                <label htmlFor="onb-one-way-distance-km-2" className="text-[11px] text-outline">
                  {f.oneWayDistance}
                </label>
                <input
                  id="onb-one-way-distance-km-2"
                  type="number"
                  min="1"
                  max="50"
                  value={habits.schoolRunDistance}
                  onChange={(e) => update({ schoolRunDistance: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-surface-container text-on-surface text-body-sm"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl border border-surface-container text-on-surface font-label-md text-label-md font-semibold hover:bg-surface-container transition-colors cursor-pointer"
        >
          {t.common.back}
        </button>
        <button
          type="button"
          onClick={onSave}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-label-md text-label-md font-bold flex items-center gap-2 hover:bg-primary-container transition-colors shadow-sm cursor-pointer"
        >
          <span>{t.onboarding.saveAndPlan}</span>
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
            check_circle
          </span>
        </button>
      </div>
    </div>
  );
};
