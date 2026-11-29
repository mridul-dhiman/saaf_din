// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  addCustomPlanAction,
  isCustomActionId,
  loadCustomPlanActions,
  removeCustomPlanAction,
} from '../customPlan';
import type { EnrichedAction } from '../../lib/impact/rulePlanner';
import { STORAGE_KEYS, localDateKey } from '../storage';

const action = (id: string, title = 'A'): EnrichedAction => ({
  id,
  type: 'keep_closed',
  memberId: null,
  start: '18:00',
  end: '19:00',
  title,
  reason: '',
  params: {},
  completed: false,
  impact: { exposureAvoidedUg: 10, co2SavedKg: null },
});

beforeEach(() => localStorage.clear());

describe('customPlan', () => {
  it('starts empty and survives corrupt storage', () => {
    expect(loadCustomPlanActions()).toEqual([]);
    localStorage.setItem(STORAGE_KEYS.customPlanActions(localDateKey()), '{');
    expect(loadCustomPlanActions()).toEqual([]);
  });

  it('adds, replaces by id and removes actions', () => {
    addCustomPlanAction(action('sim_a'));
    addCustomPlanAction(action('chat_rec_1'));
    addCustomPlanAction(action('sim_a', 'Updated'));

    expect(loadCustomPlanActions().map((a) => [a.id, a.title])).toEqual([
      ['chat_rec_1', 'A'],
      ['sim_a', 'Updated'],
    ]);

    removeCustomPlanAction('sim_a');
    expect(loadCustomPlanActions().map((a) => a.id)).toEqual(['chat_rec_1']);
  });

  it('recognises ids created by the Assistant and the Simulator only', () => {
    expect(isCustomActionId('sim_commute_0830_m1')).toBe(true);
    expect(isCustomActionId('chat_rec_123')).toBe(true);
    expect(isCustomActionId('rule_ventilate_1')).toBe(false);
  });
});
