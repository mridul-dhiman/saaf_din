// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  STORAGE_KEYS,
  localDateKey,
  readJson,
  readString,
  writeJson,
  writeString,
} from '../storage';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('storage', () => {
  it('formats the local calendar date, not the UTC one', () => {
    // 00:30 on 1 Jan local time is still 31 Dec in UTC for any timezone east of UTC
    expect(localDateKey(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
  });

  it('builds day-scoped keys from a date', () => {
    expect(STORAGE_KEYS.dailyPlan('2026-11-29')).toBe('saafdin_plan_2026-11-29_full');
    expect(STORAGE_KEYS.geminiPlan(2, '2026-11-29', 'abc')).toBe('saafdin_plan_v2_2026-11-29_abc');
  });

  it('round-trips JSON and plain strings', () => {
    writeJson('k', { a: [1, 2] });
    writeString('s', 'hello');
    expect(readJson('k')).toEqual({ a: [1, 2] });
    expect(readString('s')).toBe('hello');
  });

  it('returns null for missing keys and corrupt JSON instead of throwing', () => {
    localStorage.setItem('bad', '{not json');
    expect(readJson('missing')).toBeNull();
    expect(readJson('bad')).toBeNull();
  });

  it('swallows storage failures such as a full quota or private mode', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(() => writeJson('k', 1)).not.toThrow();
    expect(() => writeString('k', 'v')).not.toThrow();
    expect(readJson('k')).toBeNull();
    expect(readString('k')).toBeNull();
  });
});
