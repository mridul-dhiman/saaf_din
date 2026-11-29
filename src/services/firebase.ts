import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, User, Auth } from 'firebase/auth';
import { initializeFirestore, doc, setDoc, getDoc, Firestore } from 'firebase/firestore';
import { Profile } from '../types';
import type { EnrichedAction } from '../lib/impact/rulePlanner';
import { logger } from './logger';
import { STORAGE_KEYS, readJson, readString, writeJson, writeString } from './storage';

export const firebaseConfig = {
  projectId: 'saaf-din',
  appId: '1:790892695516:web:c9807566d4b2d8b781c919',
  storageBucket: 'saaf-din.firebasestorage.app',
  apiKey: 'AIzaSyBFN-KAIu0mRJ74Td2IOGqwpS2RJglYrBU',
  authDomain: 'saaf-din.firebaseapp.com',
  messagingSenderId: '790892695516',
  measurementId: 'G-KNWSG5H2E2',
};

// Initialize Firebase App
export const app: FirebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const auth: Auth = getAuth(app);
// Plan actions carry optional fields (e.g. memberId, impact parts) that may be undefined;
// Firestore rejects undefined values unless told to drop them.
export const db: Firestore = initializeFirestore(app, { ignoreUndefinedProperties: true });

let currentUser: User | null = null;

// Track auth state
onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (user) writeString(STORAGE_KEYS.authUid, user.uid);
});

/**
 * Initializes anonymous authentication as specified in HANDOFF.md.
 * Automatically signs in anonymously on startup.
 */
export async function initAnonymousAuth(): Promise<User | null> {
  if (auth.currentUser) {
    currentUser = auth.currentUser;
    return currentUser;
  }

  try {
    const cred = await signInAnonymously(auth);
    currentUser = cred.user;
    return currentUser;
  } catch (err) {
    logger.warn('Anonymous auth failed (offline or auth disabled in console):', err);
    return null;
  }
}

export function getCurrentUid(): string {
  return (
    currentUser?.uid ??
    auth.currentUser?.uid ??
    readString(STORAGE_KEYS.authUid) ??
    'anonymous_local_user'
  );
}

/** The signed-in user's own document, users/{uid}; null when signed out. */
function userDoc() {
  return auth.currentUser ? doc(db, 'users', getCurrentUid()) : null;
}

/** Merges fields into a Firestore document; failures are logged, never thrown. */
async function mergeRemote(
  ref: ReturnType<typeof doc> | null,
  fields: Record<string, unknown>,
  what: string,
): Promise<void> {
  if (!ref) return;
  try {
    await setDoc(ref, { ...fields, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (err) {
    logger.warn(`Firestore ${what} save failed:`, err);
  }
}

/** Reads a Firestore document's data, or null when signed out, missing or unreachable. */
async function readRemote(
  ref: ReturnType<typeof doc> | null,
  what: string,
): Promise<Record<string, unknown> | null> {
  if (!ref) return null;
  try {
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() ?? null) : null;
  } catch (err) {
    logger.warn(`Firestore ${what} load failed:`, err);
    return null;
  }
}

/** Saves the profile locally, then to users/{uid} when signed in. */
export async function saveProfileToFirestore(profile: Profile): Promise<void> {
  writeJson(STORAGE_KEYS.profile, profile);
  await mergeRemote(userDoc(), { profile }, 'profile');
}

/** Loads the profile from Firestore (refreshing the local copy), else from localStorage. */
export async function loadProfileFromFirestore(): Promise<Profile | null> {
  const remote = (await readRemote(userDoc(), 'profile'))?.profile as Profile | undefined;
  if (remote) {
    writeJson(STORAGE_KEYS.profile, remote);
    return remote;
  }
  return readJson<Profile>(STORAGE_KEYS.profile);
}

/** A day's plan as persisted locally and in Firestore. */
export interface StoredPlan {
  actions: EnrichedAction[];
  completionMap: Record<string, boolean>;
}

function planDoc(dateStr: string) {
  return auth.currentUser ? doc(db, 'users', getCurrentUid(), 'plans', dateStr) : null;
}

/** Saves a day's plan and completion state locally, then to users/{uid}/plans/{date}. */
export async function savePlanToFirestore(dateStr: string, planData: StoredPlan): Promise<void> {
  writeJson(STORAGE_KEYS.dailyPlan(dateStr), planData);
  await mergeRemote(
    planDoc(dateStr),
    { actions: planData.actions, completionMap: planData.completionMap },
    'plan',
  );
}

/** Loads a day's plan from localStorage first, else from Firestore (caching it locally). */
export async function loadPlanFromFirestore(dateStr: string): Promise<StoredPlan | null> {
  const local = readJson<StoredPlan>(STORAGE_KEYS.dailyPlan(dateStr));
  if (local) return local;

  const data = await readRemote(planDoc(dateStr), 'plan');
  if (!data) return null;
  const plan: StoredPlan = {
    actions: (data.actions as EnrichedAction[] | undefined) ?? [],
    completionMap: (data.completionMap as Record<string, boolean> | undefined) ?? {},
  };
  writeJson(STORAGE_KEYS.dailyPlan(dateStr), plan);
  return plan;
}

/**
 * Saves the adopted swap ids locally and as one list on users/{uid}, so un-adopting a
 * swap is synced too.
 */
export async function saveSwapsToFirestore(adoptedSwapIds: string[]): Promise<void> {
  writeJson(STORAGE_KEYS.adoptedSwaps, adoptedSwapIds);
  await mergeRemote(userDoc(), { adoptedSwaps: adoptedSwapIds }, 'swaps');
}

/** Loads adopted swap ids from localStorage first, else from users/{uid}. */
export async function loadSwapsFromFirestore(): Promise<string[] | null> {
  const local = readJson<string[]>(STORAGE_KEYS.adoptedSwaps);
  if (local) return local;

  const remote = (await readRemote(userDoc(), 'swaps'))?.adoptedSwaps;
  if (!Array.isArray(remote)) return null;
  const ids = remote.filter((id): id is string => typeof id === 'string');
  writeJson(STORAGE_KEYS.adoptedSwaps, ids);
  return ids;
}
