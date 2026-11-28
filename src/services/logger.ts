/**
 * Thin logging wrapper so diagnostics stay out of production consoles.
 * `info` and `warn` are dev-only; `error` is always reported.
 */
const isDev = import.meta.env.DEV;

export const logger = {
  info(...args: unknown[]): void {
    if (isDev) console.info('[SaafDin]', ...args);
  },
  warn(...args: unknown[]): void {
    if (isDev) console.warn('[SaafDin]', ...args);
  },
  error(...args: unknown[]): void {
    console.error('[SaafDin]', ...args);
  },
};
