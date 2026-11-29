import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProfileProvider } from '../context/ProfileContext';
import { LanguageProvider } from '../i18n';
import { DEMO_PROFILE } from '../types/demoProfile';
import type { Profile } from '../types';
import { STORAGE_KEYS } from '../services/storage';

interface Options {
  route?: string;
  /** Profile to seed into localStorage; pass null to start with no profile. */
  profile?: Profile | null;
  /** Extra localStorage entries to seed before rendering. */
  storage?: Record<string, unknown>;
}

/**
 * Renders UI inside the real Profile and Language providers and a memory router.
 * Service modules must be mocked by the calling test file.
 */
export function renderWithProviders(
  ui: React.ReactElement,
  { route = '/', profile = DEMO_PROFILE, storage = {} }: Options = {},
) {
  localStorage.clear();
  if (profile) {
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
  }
  for (const [key, value] of Object.entries(storage)) {
    localStorage.setItem(key, JSON.stringify(value));
  }
  return render(
    <ProfileProvider>
      <LanguageProvider>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path="*" element={ui} />
          </Routes>
        </MemoryRouter>
      </LanguageProvider>
    </ProfileProvider>,
  );
}
