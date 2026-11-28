import { describe, it, expect, vi, afterEach } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('logger', () => {
  it('suppresses info and warn in production but always reports errors', async () => {
    vi.stubEnv('DEV', false);
    const { logger } = await import('../logger');
    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    warn.mockClear();

    logger.warn('hidden');
    logger.error('shown');

    expect(warn).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('[SaafDin]', 'shown');
  });

  it('prefixes warnings in development', async () => {
    vi.stubEnv('DEV', true);
    const { logger } = await import('../logger');
    const warn = vi.spyOn(console, 'warn');
    warn.mockClear();

    logger.warn('visible');

    expect(warn).toHaveBeenCalledWith('[SaafDin]', 'visible');
  });
});
