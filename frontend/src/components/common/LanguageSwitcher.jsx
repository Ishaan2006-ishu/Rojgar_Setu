import { useLanguage } from '../../i18n/useLanguage.js';

export default function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div aria-label={t('common.chooseLanguage', 'Choose language')} className="language-switcher" role="group">
      <button
        aria-pressed={language === 'en'}
        onClick={() => setLanguage('en')}
        type="button"
      >
        English
      </button>
      <button
        aria-pressed={language === 'hi'}
        onClick={() => setLanguage('hi')}
        type="button"
      >
        हिंदी
      </button>
    </div>
  );
}
