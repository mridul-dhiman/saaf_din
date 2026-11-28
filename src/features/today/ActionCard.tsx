import React from 'react';
import type { Member } from '../../types';
import type { EnrichedAction } from '../../lib/impact/rulePlanner';
import { StatPill } from '../../components/StatPill';
import { titleWithMember } from '../../lib/impact/actionTitle';

interface ActionCardProps {
  act: EnrichedAction;
  members: Member[];
  onToggle: (id: string) => void;
  onOpenReceipt: (act: EnrichedAction) => void;
}

/** One planned action: completion checkbox, time, beneficiary and computed impact pills. */
export const ActionCard: React.FC<ActionCardProps> = ({
  act,
  members,
  onToggle,
  onOpenReceipt,
}) => {
  const beneficiary = act.memberId ? members.find((m) => m.id === act.memberId) : null;
  const title = titleWithMember(act.title, beneficiary);

  return (
    <div
      className={`bg-surface-container-lowest p-space-md rounded-2xl shadow-sm border transition-all relative z-10 flex items-start gap-3.5 ${
        act.completed
          ? 'border-surface-container opacity-90'
          : 'border-surface-container/80 hover:border-secondary/50'
      }`}
    >
      {/* Checkbox */}
      <input
        type="checkbox"
        aria-label={`Mark done: ${title}`}
        checked={act.completed}
        onChange={() => onToggle(act.id)}
        className="w-5 h-5 mt-1 rounded text-primary accent-primary cursor-pointer shrink-0"
      />

      {/* Card Content */}
      <div className="flex-1 min-w-0">
        {/* Top Meta Line: Time + Beneficiary Tag + Receipt Pills */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
          <div className="flex items-center gap-2">
            {act.start && act.end && (
              <span className="font-label-sm text-label-sm text-outline font-semibold">
                {act.start} – {act.end}
              </span>
            )}
            {beneficiary && (
              <span className="font-label-sm text-[10px] px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface font-semibold capitalize">
                {beneficiary.name} ({beneficiary.ageGroup})
              </span>
            )}
          </div>

          {/* Impact Receipt Pills (Clickable) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {act.impact.exposureAvoidedUg !== null && (
              <StatPill
                icon="filter_alt"
                value={act.impact.exposureAvoidedUg}
                unit="µg PM2.5"
                variant="primary"
                size="sm"
                onClick={() => onOpenReceipt({ ...act, title })}
                title="Click to view calculation breakdown"
              />
            )}

            {act.impact.co2SavedKg !== null && (
              <StatPill
                icon="eco"
                value={act.impact.co2SavedKg}
                unit="kg CO₂"
                variant="secondary"
                size="sm"
                onClick={() => onOpenReceipt({ ...act, title })}
                title="Click to view emission calculation"
              />
            )}
          </div>
        </div>

        {/* Title */}
        <h3 className="font-label-lg text-label-lg font-bold text-on-surface leading-tight">
          {title}
        </h3>

        {/* Reason */}
        <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5 leading-snug">
          {act.reason}
        </p>
      </div>
    </div>
  );
};
