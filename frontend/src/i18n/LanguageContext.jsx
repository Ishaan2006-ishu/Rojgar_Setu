import { useCallback, useMemo, useState } from 'react';
import { LanguageContext } from './language-context.js';
import { translations } from './translations.js';

const LANGUAGE_STORAGE_KEY = 'rojgar_setu_lang';
const supportedLanguages = ['en', 'hi'];

function getSavedLanguage() {
  try {
    const savedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return supportedLanguages.includes(savedLanguage) ? savedLanguage : 'en';
  } catch {
    return 'en';
  }
}

function getTranslation(language, key) {
  return key.split('.').reduce((value, part) => value?.[part], translations[language]);
}

export function LanguageProvider({ children }) {
  const [language, setCurrentLanguage] = useState(getSavedLanguage);

  const setLanguage = useCallback((nextLanguage) => {
    if (!supportedLanguages.includes(nextLanguage)) return;

    setCurrentLanguage(nextLanguage);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch {
      // Language switching remains available when browser storage is disabled.
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'hi' : 'en');
  }, [language, setLanguage]);

  const t = useCallback((key, fallback) => {
    const value = getTranslation(language, key);
    return typeof value === 'string' ? value : (fallback ?? key);
  }, [language]);

  const contextValue = useMemo(
    () => ({ language, setLanguage, toggleLanguage, t }),
    [language, setLanguage, toggleLanguage, t],
  );

  return (
    <LanguageContext.Provider value={contextValue}>
      {children}
    </LanguageContext.Provider>
  );
}

