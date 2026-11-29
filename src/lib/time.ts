/** Helpers for "HH:mm" wall-clock times, shared by the planner, validators and simulator. */

/** Matches a 24-hour "HH:mm" time. */
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_REGEX.test(value);
}

/** Minutes since midnight for an "HH:mm" time. */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Adds (possibly fractional) minutes to an "HH:mm" time, wrapping past midnight. */
export function addMinutesToTime(time: string, minutes: number): string {
  const total = Math.round(timeToMinutes(time) + minutes);
  const wrapped = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Adds (possibly fractional) hours to an "HH:mm" time, wrapping past midnight. */
export function addHoursToTime(time: string, hours: number): string {
  return addMinutesToTime(time, hours * 60);
}

/** True when the half-open ranges [startA, endA) and [startB, endB) share any time. */
export function intervalsOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return (
    Math.max(timeToMinutes(startA), timeToMinutes(startB)) <
    Math.min(timeToMinutes(endA), timeToMinutes(endB))
  );
}
