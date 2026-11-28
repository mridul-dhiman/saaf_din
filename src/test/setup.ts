import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Services log expected failures (offline, quota) through the dev logger; keep test output readable.
vi.spyOn(console, 'warn').mockImplementation(() => {});
vi.spyOn(console, 'info').mockImplementation(() => {});

// jsdom does not implement scrolling.
if (typeof window !== 'undefined') {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
}
