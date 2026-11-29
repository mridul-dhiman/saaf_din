import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Profile } from '../types';
import { DEMO_PROFILE } from '../types/demoProfile';
import {
  initAnonymousAuth,
  loadProfileFromFirestore,
  saveProfileToFirestore,
} from '../services/firebase';
import { STORAGE_KEYS, readJson, readString, writeJson, writeString } from '../services/storage';

interface ProfileContextType {
  profile: Profile;
  hasProfile: boolean;
  isLoading: boolean;
  isDemo: boolean;
  setProfile: (p: Profile, isDemo?: boolean) => void;
  loadDemoProfile: () => void;
  resetToDemo: () => void;
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Check local storage immediately on initial render
  const [profileState, setProfileState] = useState<Profile | null>(() =>
    readJson<Profile>(STORAGE_KEYS.profile),
  );
  const [isDemo, setIsDemo] = useState<boolean>(() => readString(STORAGE_KEYS.isDemo) === 'true');

  const [isLoading, setIsLoading] = useState<boolean>(true);
  // Whether a profile was found in localStorage at mount; decides if Firestore is consulted.
  const hadLocalProfileAtMount = useRef(profileState !== null);

  useEffect(() => {
    let isMounted = true;

    async function initAuthAndProfile() {
      // 1. Initialize anonymous authentication on startup
      await initAnonymousAuth();

      // 2. If no local profile found, attempt to load from Firestore
      if (!hadLocalProfileAtMount.current) {
        // Never throws; also refreshes the local copy of the profile
        const remoteProfile = await loadProfileFromFirestore();
        if (isMounted && remoteProfile) {
          setProfileState(remoteProfile);
          setIsDemo(false);
          writeString(STORAGE_KEYS.isDemo, 'false');
        }
      }

      if (isMounted) {
        setIsLoading(false);
      }
    }

    initAuthAndProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  const setProfile = (newProfile: Profile, markAsDemo = false) => {
    setProfileState(newProfile);
    setIsDemo(markAsDemo);
    writeJson(STORAGE_KEYS.profile, newProfile);
    writeString(STORAGE_KEYS.isDemo, markAsDemo ? 'true' : 'false');
    // Syncs to Firestore when signed in (in the background; failures are logged)
    saveProfileToFirestore(newProfile);
  };

  const loadDemoProfile = () => {
    setProfile(DEMO_PROFILE, true);
  };

  const resetToDemo = () => {
    loadDemoProfile();
  };

  // While loading on startup, render a minimal clean loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 border-3 border-primary/20 border-t-primary rounded-full animate-spin"></div>
        <span className="font-label-md text-label-md text-on-surface-variant font-semibold mt-3">
          Loading SaafDin…
        </span>
      </div>
    );
  }

  // If no profile exists yet, fallback to DEMO_PROFILE for type-safety while hasProfile is false
  const activeProfile = profileState || DEMO_PROFILE;
  const hasProfile = profileState !== null;

  return (
    <ProfileContext.Provider
      value={{
        profile: activeProfile,
        hasProfile,
        isLoading,
        isDemo,
        setProfile,
        loadDemoProfile,
        resetToDemo,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
};

export function useProfile(): ProfileContextType {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useProfile must be used within a ProfileProvider');
  }
  return ctx;
}
