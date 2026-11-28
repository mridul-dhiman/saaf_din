import React, { createContext, useContext } from 'react';
import { TranslationDictionary } from './types';
import { en } from './en';
import { hi } from './hi';
import { useProfile } from '../context/ProfileContext';
import { logger } from '../services/logger';

interface LanguageContextType {
  language: 'en' | 'hi';
  setLanguage: (lang: 'en' | 'hi') => void;
  t: TranslationDictionary;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, setProfile } = useProfile();
  // The profile is the single source of truth for the UI language.
  const lang: 'en' | 'hi' = profile.language || 'en';

  const setLanguage = (newLang: 'en' | 'hi') => {
    setProfile({
      ...profile,
      language: newLang,
    });
    try {
      localStorage.setItem('saafdin_lang', newLang);
    } catch (e) {
      logger.warn(e);
    }
  };

  const t = lang === 'hi' ? hi : en;

  return (
    <LanguageContext.Provider value={{ language: lang, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextType {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
