import { useEffect, useState } from 'react';
import type { HourlyForecast, Profile } from '../../types';
import type { DayWindowsResult } from '../../lib/aqi';
import { generateRuleBasedPlan, EnrichedAction } from '../../lib/impact/rulePlanner';
import { generateGeminiPlan, PlanSource } from '../../services/gemini';
import { savePlanToFirestore, loadPlanFromFirestore } from '../../services/firebase';
import { logger } from '../../services/logger';
import { loadCustomPlanActions, isCustomActionId } from '../../services/customPlan';
import { HABIT_SWAPS } from '../swaps/swapsData';

export interface DailyPlan {
  actions: EnrichedAction[];
  planSource: PlanSource | 'pending';
  toggleAction: (id: string) => void;
}

/**
 * Loads today's plan: shows the rule-based plan immediately, restores saved completion
 * state, then replaces it with a Gemini plan when one validates. Completion is persisted
 * to localStorage and Firestore.
 */
export function useDailyPlan(
  profile: Profile,
  forecast: HourlyForecast | null,
  windowsResult: DayWindowsResult,
): DailyPlan {
  const [actions, setActions] = useState<EnrichedAction[]>([]);
  const [planSource, setPlanSource] = useState<PlanSource | 'pending'>('pending');
  const todayDateStr = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!forecast || forecast.points.length === 0) return;

    let active = true;
    setPlanSource('pending');

    // First render immediate rule-based plan so UI is never blank
    const initialPlan = generateRuleBasedPlan(profile, forecast.points, windowsResult);

    // Actions the user added from the Assistant or the Simulator
    const customActions = loadCustomPlanActions();
    const customIds = new Set(customActions.map((a) => a.id));

    const applyCompletions = (
      planList: EnrichedAction[],
      completionMap: Record<string, boolean>,
    ) => {
      // A saved plan may still hold a custom action the user has since removed
      const kept = planList.filter((a) => !isCustomActionId(a.id) || customIds.has(a.id));
      const existingIds = new Set(kept.map((a) => a.id));
      const combined = [...kept];
      for (const custom of customActions) {
        if (!existingIds.has(custom.id)) {
          combined.push(custom);
        }
      }
      return combined.map((act) => ({
        ...act,
        completed: completionMap[act.id] !== undefined ? completionMap[act.id] : act.completed,
      }));
    };

    // Load saved plan from localStorage/Firestore first
    loadPlanFromFirestore(todayDateStr).then((savedData) => {
      if (!active) return;
      const savedCompletion = savedData?.completionMap || {};
      const planToUse =
        savedData?.actions && savedData.actions.length > 0 ? savedData.actions : initialPlan;
      setActions(applyCompletions(planToUse, savedCompletion));

      // Load adopted swaps to feed into Gemini prompt
      let adoptedSwapIds: string[] = [];
      try {
        const savedSwaps = localStorage.getItem('saafdin_adopted_swaps');
        if (savedSwaps) adoptedSwapIds = JSON.parse(savedSwaps);
      } catch {
        // ignore
      }

      // Gemini needs the swap details, not just their ids
      const adoptedSwaps = HABIT_SWAPS.filter((s) => adoptedSwapIds.includes(s.id));

      // Then attempt Gemini plan asynchronously
      generateGeminiPlan(profile, forecast.points, windowsResult, adoptedSwaps)
        .then(({ actions: geminiPlan, source }) => {
          if (!active) return;
          setPlanSource(geminiPlan.length > 0 ? source : 'rules');
          if (geminiPlan.length > 0) {
            const enrichedWithCompletions = applyCompletions(geminiPlan, savedCompletion);
            setActions(enrichedWithCompletions);
            savePlanToFirestore(todayDateStr, {
              actions: enrichedWithCompletions,
              completionMap: savedCompletion,
            });
          }
        })
        .catch((err) => {
          if (active) setPlanSource('rules');
          logger.warn('Gemini plan generation error, maintaining rule-based plan:', err);
        });
    });

    return () => {
      active = false;
    };
  }, [forecast, profile, windowsResult, todayDateStr]);

  const toggleAction = (id: string) => {
    const updated = actions.map((act) =>
      act.id === id ? { ...act, completed: !act.completed } : act,
    );
    setActions(updated);

    // Persist completion state to localStorage and Firestore
    const stateMap = updated.reduce<Record<string, boolean>>((acc, act) => {
      acc[act.id] = !!act.completed;
      return acc;
    }, {});
    savePlanToFirestore(todayDateStr, { actions: updated, completionMap: stateMap });
  };

  return { actions, planSource, toggleAction };
}
