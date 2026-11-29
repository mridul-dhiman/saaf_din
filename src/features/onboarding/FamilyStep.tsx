import React, { useState } from 'react';
import { useLanguage } from '../../i18n';
import type { Member, AgeGroup, Sensitivity, Intensity } from '../../types';

interface FamilyStepProps {
  members: Member[];
  setMembers: (members: Member[]) => void;
  onBack: () => void;
  onNext: () => void;
}

export const FamilyStep: React.FC<FamilyStepProps> = ({ members, setMembers, onBack, onNext }) => {
  const { t } = useLanguage();
  const f = t.onboardingForm;

  // Member editing modal/inline state
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberAgeGroup, setNewMemberAgeGroup] = useState<AgeGroup>('adult');
  const [newMemberSensitivities, setNewMemberSensitivities] = useState<Sensitivity[]>([]);
  const [hasRoutine, setHasRoutine] = useState(false);
  const [newMemberRoutineLabel, setNewMemberRoutineLabel] = useState('');
  const [newMemberRoutineStart, setNewMemberRoutineStart] = useState('07:00');
  const [newMemberRoutineEnd, setNewMemberRoutineEnd] = useState('08:00');
  const [newMemberRoutineOutdoors, setNewMemberRoutineOutdoors] = useState(true);
  const [newMemberRoutineIntensity, setNewMemberRoutineIntensity] = useState<Intensity>('moderate');

  // Add Member
  const handleAddMember = () => {
    if (!newMemberName.trim()) return;

    const routine =
      hasRoutine && newMemberRoutineLabel.trim()
        ? {
            label: newMemberRoutineLabel.trim(),
            start: newMemberRoutineStart,
            end: newMemberRoutineEnd,
            outdoors: newMemberRoutineOutdoors,
            intensity: newMemberRoutineIntensity,
          }
        : undefined;

    const newMember: Member = {
      id: `m_${Date.now()}`,
      name: newMemberName.trim(),
      ageGroup: newMemberAgeGroup,
      sensitivities: newMemberSensitivities,
      routine,
    };
    setMembers([...members, newMember]);
    setNewMemberName('');
    setNewMemberAgeGroup('adult');
    setNewMemberSensitivities([]);
    setHasRoutine(false);
    setNewMemberRoutineLabel('');
    setNewMemberRoutineStart('07:00');
    setNewMemberRoutineEnd('08:00');
    setNewMemberRoutineOutdoors(true);
    setNewMemberRoutineIntensity('moderate');
  };

  // Removing the last member is allowed; Continue stays disabled until one is added again
  const handleRemoveMember = (id: string) => setMembers(members.filter((m) => m.id !== id));

  const toggleSensitivity = (s: Sensitivity) => {
    if (newMemberSensitivities.includes(s)) {
      setNewMemberSensitivities(newMemberSensitivities.filter((x) => x !== s));
    } else {
      setNewMemberSensitivities([...newMemberSensitivities, s]);
    }
  };

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-space-md lg:p-space-lg shadow-sm border border-surface-container flex flex-col gap-space-lg">
      <div>
        <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          {t.onboarding.step2Title}
        </h2>
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          {t.onboarding.step2Desc}
        </p>
      </div>

      {/* Current Members List */}
      <div className="flex flex-col gap-space-sm">
        {members.map((member) => (
          <div
            key={member.id}
            className="p-space-sm rounded-xl bg-surface-container-low flex items-center justify-between border border-surface-container/60"
          >
            <div className="flex items-center gap-space-sm">
              <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-label-md">
                {member.name.charAt(0)}
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="font-label-md text-label-md text-on-surface font-bold">
                    {member.name}
                  </span>
                  <span className="text-[11px] text-outline capitalize bg-surface-container px-2 py-0.5 rounded-full font-semibold">
                    {f.ageGroupNames[member.ageGroup]}
                  </span>
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  {member.sensitivities.map((s) => (
                    <span
                      key={s}
                      className="font-label-sm text-[10px] px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface font-semibold capitalize"
                    >
                      {f.sensitivityNames[s]}
                    </span>
                  ))}
                </div>
                {member.routine && (
                  <div className="flex items-center gap-1 mt-1 text-[11px] text-on-surface-variant font-medium">
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-[13px] text-primary"
                    >
                      schedule
                    </span>
                    <span>
                      {member.routine.label} ({member.routine.start}–{member.routine.end}
                      {member.routine.outdoors ? `, ${f.outdoorsTag}` : ''})
                    </span>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleRemoveMember(member.id)}
              aria-label={f.removeMember.replace('{name}', member.name)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:text-error hover:bg-error-container/20 transition-colors"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                delete
              </span>
            </button>
          </div>
        ))}
      </div>

      {/* Add New Member Box */}
      <div className="p-space-md rounded-xl bg-surface-container-low border border-surface-container flex flex-col gap-space-sm">
        <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-bold">
          {t.onboarding.addMember}
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            aria-label={f.memberNameAria}
            placeholder={f.memberNamePlaceholder}
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-surface-container-lowest border border-surface-container text-on-surface text-body-sm focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <select
            aria-label={f.memberAgeAria}
            value={newMemberAgeGroup}
            onChange={(e) => setNewMemberAgeGroup(e.target.value as AgeGroup)}
            className="px-3 py-2 rounded-xl bg-surface-container-lowest border border-surface-container text-on-surface text-body-sm focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {(['child', 'adult', 'elderly'] as AgeGroup[]).map((age) => (
              <option key={age} value={age}>
                {f.ageGroupOptions[age]}
              </option>
            ))}
          </select>
        </div>

        {/* Sensitivity chips */}
        <div className="flex flex-col gap-1 mt-1">
          <span className="text-[11px] text-outline">{f.sensitivityTags}</span>
          <div className="flex flex-wrap gap-1.5">
            {(['child', 'elderly', 'asthma', 'pregnant'] as Sensitivity[]).map((tag) => {
              const active = newMemberSensitivities.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleSensitivity(tag)}
                  className={`px-2.5 py-1 rounded-full text-label-sm font-semibold capitalize transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  {f.sensitivityNames[tag]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Routine Section */}
        <div className="pt-2 border-t border-surface-container/60 flex flex-col gap-2">
          <label className="flex items-center gap-2 cursor-pointer text-[12px] font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={hasRoutine}
              onChange={(e) => setHasRoutine(e.target.checked)}
              className="w-4 h-4 rounded text-primary accent-primary cursor-pointer"
            />
            <span>{f.addRoutine}</span>
          </label>

          {hasRoutine && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-surface-container-lowest rounded-xl border border-surface-container">
              <div className="sm:col-span-2">
                <label htmlFor="onb-routine-description" className="text-[11px] text-outline">
                  {f.routineDescription}
                </label>
                <input
                  id="onb-routine-description"
                  type="text"
                  placeholder={f.routinePlaceholder}
                  value={newMemberRoutineLabel}
                  onChange={(e) => setNewMemberRoutineLabel(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
                />
              </div>
              <div>
                <label htmlFor="onb-start-time" className="text-[11px] text-outline">
                  {f.startTime}
                </label>
                <input
                  id="onb-start-time"
                  type="time"
                  value={newMemberRoutineStart}
                  onChange={(e) => setNewMemberRoutineStart(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
                />
              </div>
              <div>
                <label htmlFor="onb-end-time" className="text-[11px] text-outline">
                  {f.endTime}
                </label>
                <input
                  id="onb-end-time"
                  type="time"
                  value={newMemberRoutineEnd}
                  onChange={(e) => setNewMemberRoutineEnd(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
                />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <label className="flex items-center gap-1.5 cursor-pointer text-[12px] text-on-surface">
                  <input
                    type="checkbox"
                    checked={newMemberRoutineOutdoors}
                    onChange={(e) => setNewMemberRoutineOutdoors(e.target.checked)}
                    className="w-4 h-4 rounded text-primary accent-primary"
                  />
                  <span>{f.takesPlaceOutdoors}</span>
                </label>
              </div>
              <div>
                <label htmlFor="onb-physical-intensity" className="text-[11px] text-outline">
                  {f.physicalIntensity}
                </label>
                <select
                  id="onb-physical-intensity"
                  value={newMemberRoutineIntensity}
                  onChange={(e) => setNewMemberRoutineIntensity(e.target.value as Intensity)}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-container-low border border-surface-container text-on-surface text-body-sm"
                >
                  {(['rest', 'light', 'moderate', 'vigorous'] as Intensity[]).map((level) => (
                    <option key={level} value={level}>
                      {f.intensityOptions[level]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleAddMember}
          disabled={!newMemberName.trim()}
          className="mt-1 self-start px-4 py-2 rounded-xl bg-surface-container text-primary font-label-md text-label-md font-bold hover:bg-surface-container-high transition-colors disabled:opacity-50 cursor-pointer"
        >
          + {t.onboarding.addMember}
        </button>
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
        {members.length === 0 && (
          <p role="status" className="text-[12px] text-on-surface-variant px-2">
            {t.onboarding.addMemberToContinue}
          </p>
        )}
        <button
          type="button"
          onClick={onNext}
          disabled={members.length === 0}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-label-md text-label-md font-semibold flex items-center gap-2 hover:bg-primary-container transition-colors shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
