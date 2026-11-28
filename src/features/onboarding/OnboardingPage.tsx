import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../context/ProfileContext';
import { useLanguage } from '../../i18n';
import type { Member, Profile } from '../../types';
import { saveProfileToFirestore } from '../../services/firebase';
import { LocationStep } from './LocationStep';
import { FamilyStep } from './FamilyStep';
import { HabitsStep, HabitsState } from './HabitsStep';

const DEFAULT_COOKING_TIMES = [
  { start: '07:30', end: '08:30' },
  { start: '19:30', end: '20:30' },
];

/** Seeds the habits form from an existing (or demo) profile. */
function habitsFromProfile(profile: Profile): HabitsState {
  return {
    commuteMode: profile.commute.mode,
    commuteDistance: profile.commute.distanceKm,
    departs: profile.commute.departs,
    returns: profile.commute.returns,
    cookingFuel: profile.cookingFuel,
    hasExhaust: profile.hasExhaust,
    hasPurifier: profile.hasPurifier,
    cookingTimes:
      profile.cookingTimes && profile.cookingTimes.length > 0
        ? profile.cookingTimes
        : DEFAULT_COOKING_TIMES,
    hasSchoolRun: !!profile.schoolRun || profile.members.some((m) => m.ageGroup === 'child'),
    schoolRunTime: profile.schoolRun?.time || '07:45',
    schoolRunDistance: profile.schoolRun?.distanceKm || 6,
  };
}

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { profile, hasProfile, setProfile, loadDemoProfile } = useProfile();
  const { t } = useLanguage();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  // A first-time visitor starts with an empty household and no location; `profile` is
  // then only the demo fallback, used for neutral habit defaults (commute, cooking times).
  const [locationName, setLocationName] = useState(hasProfile ? profile.location.name : '');
  const [lat, setLat] = useState(profile.location.lat);
  const [lon, setLon] = useState(profile.location.lon);
  const [locationConfirmed, setLocationConfirmed] = useState(hasProfile);
  const [members, setMembers] = useState<Member[]>(hasProfile ? profile.members : []);
  const [habits, setHabits] = useState<HabitsState>(() =>
    habitsFromProfile(hasProfile ? profile : { ...profile, members: [], schoolRun: undefined }),
  );

  const canOpenStep = (target: 1 | 2 | 3) =>
    target === 1 || (locationConfirmed && (target === 2 || members.length > 0));

  const handleQueryChange = (text: string) => {
    setLocationName(text);
    setLocationConfirmed(false);
  };

  const handlePick = (name: string, pickedLat: number, pickedLon: number) => {
    setLocationName(name);
    setLat(pickedLat);
    setLon(pickedLon);
    setLocationConfirmed(true);
  };

  const updateHabits = (patch: Partial<HabitsState>) =>
    setHabits((prev) => ({ ...prev, ...patch }));

  // Demo household: loads DEMO_PROFILE with isDemo: true and routes to /today
  const handleLoadDemo = () => {
    loadDemoProfile();
    navigate('/today');
  };

  const handleSaveProfile = async () => {
    const updatedProfile: Profile = {
      location: { name: locationName, lat, lon },
      members,
      commute: {
        mode: habits.commuteMode,
        distanceKm: habits.commuteDistance,
        departs: habits.departs,
        returns: habits.returns,
      },
      cookingFuel: habits.cookingFuel,
      hasExhaust: habits.hasExhaust,
      hasPurifier: habits.hasPurifier,
      cookingTimes: habits.cookingTimes.filter((ct) => ct.start && ct.end),
      schoolRun:
        habits.hasSchoolRun && habits.schoolRunDistance > 0
          ? { time: habits.schoolRunTime, distanceKm: habits.schoolRunDistance }
          : undefined,
      language: profile.language || 'en',
    };

    setProfile(updatedProfile);
    await saveProfileToFirestore(updatedProfile);
    navigate('/today');
  };

  return (
    <div className="flex flex-col gap-space-lg max-w-3xl mx-auto w-full pb-12">
      {/* Top Header Card */}
      <div className="bg-surface-container-lowest rounded-2xl p-space-md lg:p-space-lg shadow-sm border border-surface-container flex flex-col gap-space-sm">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-space-sm">
            <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center font-bold">
              <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
                home
              </span>
            </div>
            <div className="flex flex-col">
              <h1 className="font-headline-md text-headline-sm lg:text-headline-md text-on-surface font-bold">
                {t.onboarding.title}
              </h1>
              <span className="font-body-sm text-body-sm text-on-surface-variant">
                {t.onboarding.subtitle}
              </span>
            </div>
          </div>

          <button
            onClick={handleLoadDemo}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary-container/20 text-on-secondary-container hover:bg-secondary-container/30 transition-colors font-label-md text-label-md font-semibold cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[16px] text-secondary"
            >
              magic_button
            </span>
            <span>{t.common.tryDemo}</span>
          </button>
        </div>

        {/* Step Indicator Progress Bar */}
        <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-surface-container">
          <button
            type="button"
            aria-current={step === 1 ? 'step' : undefined}
            disabled={!canOpenStep(1)}
            onClick={() => setStep(1)}
            className={`flex-1 flex items-center gap-2 pb-1 border-b-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
              step === 1
                ? 'border-primary text-primary font-bold'
                : 'border-surface-container text-outline'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-[11px]">
              1
            </span>
            <span className="font-label-sm text-label-sm">Location</span>
          </button>
          <button
            type="button"
            aria-current={step === 2 ? 'step' : undefined}
            disabled={!canOpenStep(2)}
            onClick={() => setStep(2)}
            className={`flex-1 flex items-center gap-2 pb-1 border-b-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
              step === 2
                ? 'border-primary text-primary font-bold'
                : 'border-surface-container text-outline'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-[11px]">
              2
            </span>
            <span className="font-label-sm text-label-sm">Family</span>
          </button>
          <button
            type="button"
            aria-current={step === 3 ? 'step' : undefined}
            disabled={!canOpenStep(3)}
            onClick={() => setStep(3)}
            className={`flex-1 flex items-center gap-2 pb-1 border-b-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
              step === 3
                ? 'border-primary text-primary font-bold'
                : 'border-surface-container text-outline'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-surface-container flex items-center justify-center text-[11px]">
              3
            </span>
            <span className="font-label-sm text-label-sm">Habits</span>
          </button>
        </div>
      </div>

      {step === 1 && (
        <LocationStep
          locationName={locationName}
          lat={lat}
          lon={lon}
          locationConfirmed={locationConfirmed}
          onQueryChange={handleQueryChange}
          onPick={handlePick}
          onNext={() => setStep(2)}
        />
      )}

      {step === 2 && (
        <FamilyStep
          members={members}
          setMembers={setMembers}
          onBack={() => setStep(1)}
          onNext={() => setStep(3)}
        />
      )}

      {step === 3 && (
        <HabitsStep
          habits={habits}
          update={updateHabits}
          onBack={() => setStep(2)}
          onSave={handleSaveProfile}
        />
      )}

      {/* Privacy and Medical Disclaimer footer */}
      <div className="flex items-center gap-2 text-outline text-[12px] px-2">
        <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
          info
        </span>
        <span>
          Profile is stored in your private Firebase document and cached in your browser. SaafDin
          provides screening guidance and does not replace medical advice.
        </span>
      </div>
    </div>
  );
};
