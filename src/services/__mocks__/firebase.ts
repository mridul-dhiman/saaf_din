import { vi } from 'vitest';

// Automatic mock used by component tests via vi.mock('.../services/firebase').
export const app = {};
export const auth = { currentUser: null };
export const db = {};
export const initAnonymousAuth = vi.fn(async () => null);
export const getCurrentUid = vi.fn(() => 'test_uid');
export const saveProfileToFirestore = vi.fn(async () => undefined);
export const loadProfileFromFirestore = vi.fn(async () => null);
export const savePlanToFirestore = vi.fn(async () => undefined);
export const loadPlanFromFirestore = vi.fn(async () => null);
export const saveSwapsToFirestore = vi.fn(async () => undefined);
export const loadSwapsFromFirestore = vi.fn(async () => null);
