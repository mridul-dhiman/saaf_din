import { describe, it, expect } from 'vitest';
import { addHoursToTime, addMinutesToTime, intervalsOverlap, isTime, timeToMinutes } from '../time';

describe('time helpers', () => {
  it('validates 24-hour HH:mm strings', () => {
    expect(isTime('00:00')).toBe(true);
    expect(isTime('23:59')).toBe(true);
    expect(isTime('24:00')).toBe(false);
    expect(isTime('7:30')).toBe(false);
    expect(isTime(null)).toBe(false);
  });

  it('converts to minutes since midnight', () => {
    expect(timeToMinutes('08:30')).toBe(510);
  });

  it('adds minutes and fractional hours, rounding and wrapping past midnight', () => {
    expect(addMinutesToTime('08:30', 54)).toBe('09:24');
    expect(addHoursToTime('08:30', 0.9)).toBe('09:24');
    expect(addHoursToTime('23:30', 1)).toBe('00:30');
    expect(addMinutesToTime('00:10', -20)).toBe('23:50');
  });

  it('treats ranges as half-open, so back-to-back ranges do not overlap', () => {
    expect(intervalsOverlap('06:00', '14:00', '14:00', '16:00')).toBe(false);
    expect(intervalsOverlap('06:00', '14:30', '14:00', '16:00')).toBe(true);
  });
});
