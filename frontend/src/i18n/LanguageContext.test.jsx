import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import LanguageSwitcher from '../components/common/LanguageSwitcher.jsx';
import { LanguageProvider } from './LanguageContext.jsx';
import { useLanguage } from './useLanguage.js';

function TranslationProbe() {
  const { t } = useLanguage();
  return <p>{t('dashboard.title')}</p>;
}

describe('language provider', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(cleanup);

  it('switches languages and persists the selection for the next page load', () => {
    render(
      <LanguageProvider>
        <LanguageSwitcher />
        <TranslationProbe />
      </LanguageProvider>,
    );

    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'हिंदी' }));

    expect(screen.getByText('डैशबोर्ड')).toBeInTheDocument();
    expect(window.localStorage.getItem('rojgar_setu_lang')).toBe('hi');
    expect(screen.getByRole('button', { name: 'हिंदी' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('defaults to English for an unsupported saved language and returns a fallback for missing keys', () => {
    window.localStorage.setItem('rojgar_setu_lang', 'fr');
    function MissingTranslationProbe() {
      const { t } = useLanguage();
      return <p>{t('missing.key', 'Fallback text')}</p>;
    }

    render(
      <LanguageProvider>
        <TranslationProbe />
        <MissingTranslationProbe />
      </LanguageProvider>,
    );

    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Fallback text')).toBeInTheDocument();
  });

  it('restores a supported language from local storage', () => {
    window.localStorage.setItem('rojgar_setu_lang', 'hi');

    render(
      <LanguageProvider>
        <TranslationProbe />
      </LanguageProvider>,
    );

    expect(screen.getByText('डैशबोर्ड')).toBeInTheDocument();
  });
});
