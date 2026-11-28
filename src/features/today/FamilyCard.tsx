import React from 'react';
import { NavLink } from 'react-router-dom';
import { useLanguage } from '../../i18n';
import type { Member } from '../../types';

interface FamilyCardProps {
  members: Member[];
  memberSubtotals: Record<string, number>;
}

/** Household members with each one's computed exposure avoided today. */
export const FamilyCard: React.FC<FamilyCardProps> = ({ members, memberSubtotals }) => {
  const { t } = useLanguage();

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-space-md shadow-sm border border-surface-container flex flex-col gap-space-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
          {t.today.family}
        </h3>
        <NavLink
          to="/onboarding"
          className="font-label-sm text-label-sm text-secondary hover:underline font-semibold"
        >
          {t.common.manage}
        </NavLink>
      </div>

      <div className="flex flex-col gap-2">
        {members.map((member) => (
          <div
            key={member.id}
            className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between border border-surface-container/50"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 font-bold text-label-sm">
                {member.name.charAt(0)}
              </div>
              <div className="flex flex-col truncate">
                <span className="font-label-md text-label-md text-on-surface font-semibold truncate">
                  {member.name}
                </span>
                <span className="font-body-sm text-[11px] text-on-surface-variant capitalize truncate">
                  {member.ageGroup}
                </span>
                {member.routine && (
                  <span className="font-label-sm text-[10px] text-primary truncate">
                    {member.routine.label} ({member.routine.start}–{member.routine.end})
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              {memberSubtotals[member.id] > 0 && (
                <span className="font-label-sm text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold">
                  {memberSubtotals[member.id]} µg {t.today.pm25Avoided}
                </span>
              )}
              {member.sensitivities.map((s) => (
                <span
                  key={s}
                  className="font-label-sm text-[10px] px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface font-semibold capitalize"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
