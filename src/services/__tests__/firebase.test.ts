// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Profile } from '../../types';

// --- Firebase SDK mocks ------------------------------------------------------
const authState: { currentUser: { uid: string } | null } = { currentUser: null };
const signInAnonymously = vi.fn();
const setDoc = vi.fn();
const getDoc = vi.fn();

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({})),
  getApps: vi.fn(() => []),
}));

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => authState),
  signInAnonymously: (...args: unknown[]) => signInAnonymously(...args),
  onAuthStateChanged: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  initializeFirestore: vi.fn(() => ({})),
  doc: vi.fn((_db: unknown, ...path: string[]) => path.join('/')),
  setDoc: (...args: unknown[]) => setDoc(...args),
  getDoc: (...args: unknown[]) => getDoc(...args),
}));

const fb = await import('../firebase');

const PROFILE: Profile = {
  location: { name: 'Delhi', lat: 28.61, lon: 77.23 },
  members: [{ id: 'm1', name: 'Arjun', ageGroup: 'adult', sensitivities: [] }],
  commute: { mode: 'metro', distanceKm: 10, departs: '08:30', returns: '18:00' },
  cookingFuel: 'png',
  hasExhaust: true,
  hasPurifier: false,
  language: 'en',
};

beforeEach(() => {
  localStorage.clear();
  authState.currentUser = null;
  signInAnonymously.mockReset();
  setDoc.mockReset();
  getDoc.mockReset();
});

describe('anonymous auth', () => {
  it('signs in anonymously and returns the user', async () => {
    signInAnonymously.mockResolvedValueOnce({ user: { uid: 'u1' } });

    const user = await fb.initAnonymousAuth();

    expect(user?.uid).toBe('u1');
    expect(fb.getCurrentUid()).toBe('u1');
  });

  it('returns null instead of throwing when auth is unavailable', async () => {
    signInAnonymously.mockRejectedValueOnce(new Error('network'));

    await expect(fb.initAnonymousAuth()).resolves.toBeNull();
  });
});

describe('profile persistence', () => {
  it('always writes locally and skips Firestore when signed out', async () => {
    await fb.saveProfileToFirestore(PROFILE);

    expect(JSON.parse(localStorage.getItem('saafdin_profile')!)).toEqual(PROFILE);
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('writes under users/{uid} when signed in', async () => {
    authState.currentUser = { uid: 'u42' };

    await fb.saveProfileToFirestore(PROFILE);

    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc.mock.calls[0][0]).toMatch(/^users\//);
    expect(setDoc.mock.calls[0][1]).toMatchObject({ profile: PROFILE });
  });

  it('keeps the local copy when the Firestore write fails', async () => {
    authState.currentUser = { uid: 'u42' };
    setDoc.mockRejectedValueOnce(new Error('permission-denied'));

    await expect(fb.saveProfileToFirestore(PROFILE)).resolves.toBeUndefined();
    expect(localStorage.getItem('saafdin_profile')).not.toBeNull();
  });

  it('loads the remote profile and refreshes the local cache', async () => {
    authState.currentUser = { uid: 'u42' };
    getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ profile: PROFILE }) });

    expect(await fb.loadProfileFromFirestore()).toEqual(PROFILE);
    expect(localStorage.getItem('saafdin_profile')).not.toBeNull();
  });

  it('falls back to the local profile when Firestore is unreachable', async () => {
    authState.currentUser = { uid: 'u42' };
    localStorage.setItem('saafdin_profile', JSON.stringify(PROFILE));
    getDoc.mockRejectedValueOnce(new Error('offline'));

    expect(await fb.loadProfileFromFirestore()).toEqual(PROFILE);
  });
});

describe('plan persistence', () => {
  const plan = { actions: [], completionMap: { a1: true } };

  it('round-trips a plan through localStorage while signed out', async () => {
    await fb.savePlanToFirestore('2026-11-29', plan);

    expect(await fb.loadPlanFromFirestore('2026-11-29')).toEqual(plan);
    expect(getDoc).not.toHaveBeenCalled();
  });

  it('loads from Firestore when there is no local copy, then caches it', async () => {
    authState.currentUser = { uid: 'u42' };
    getDoc.mockResolvedValueOnce({ exists: () => true, data: () => plan });

    expect(await fb.loadPlanFromFirestore('2026-11-29')).toEqual(plan);
    expect(localStorage.getItem('saafdin_plan_2026-11-29_full')).not.toBeNull();
  });

  it('returns null when no plan exists anywhere', async () => {
    expect(await fb.loadPlanFromFirestore('2026-11-29')).toBeNull();
  });
});

describe('swap persistence', () => {
  it('stores adopted swap ids locally and as one list on the user document', async () => {
    authState.currentUser = { uid: 'u42' };

    await fb.saveSwapsToFirestore(['s1', 's2']);

    expect(await fb.loadSwapsFromFirestore()).toEqual(['s1', 's2']);
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc.mock.calls[0][1]).toMatchObject({ adoptedSwaps: ['s1', 's2'] });
  });

  it('syncs un-adopting too, by saving the full current list', async () => {
    authState.currentUser = { uid: 'u42' };

    await fb.saveSwapsToFirestore(['s1', 's2']);
    await fb.saveSwapsToFirestore(['s2']);

    expect(setDoc.mock.calls.at(-1)![1]).toMatchObject({ adoptedSwaps: ['s2'] });
  });

  it('loads adopted swaps from the user document when nothing is cached, and caches them', async () => {
    authState.currentUser = { uid: 'u42' };
    getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ adoptedSwaps: ['s1', 7] }) });

    expect(await fb.loadSwapsFromFirestore()).toEqual(['s1']);
    expect(JSON.parse(localStorage.getItem('saafdin_adopted_swaps')!)).toEqual(['s1']);
  });

  it('returns null when no swaps are stored anywhere', async () => {
    expect(await fb.loadSwapsFromFirestore()).toBeNull();
  });
});
