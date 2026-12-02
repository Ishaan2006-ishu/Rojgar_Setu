import { useContext } from 'react';
import { LanguageContext } from './language-context.js';
import { translations } from './translations.js';

const englishFallbackContext = {
  language: 'en',
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key, fallback) => {
    const value = key.split('.').reduce((entry, part) => entry?.[part], translations.en);
    return typeof value === 'string' ? value : (fallback ?? key);
  },
};

export function useLanguage() {
  return useContext(LanguageContext) ?? englishFallbackContext;
}
