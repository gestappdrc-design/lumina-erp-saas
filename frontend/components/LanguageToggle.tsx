import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';

interface LanguageToggleProps {
  variant?: 'icon' | 'pill';
  className?: string;
}

// Emoji flags — rendered slightly larger so they stay legible on all OS fonts.
const FLAG_FR = '🇫🇷';
const FLAG_EN = '🇬🇧';

/**
 * Reusable language toggle between FR and EN.
 *
 * - `pill`: Two side-by-side buttons (FR | EN). Ideal for the login page header.
 * - `icon`: Compact single-button toggle showing the active language code next
 *   to the globe icon. Ideal for the app toolbar (next to dark mode).
 */
export const LanguageToggle: React.FC<LanguageToggleProps> = ({ variant = 'icon', className = '' }) => {
  const { language, setLanguage, toggleLanguage, t } = useLanguage();

  if (variant === 'pill') {
    return (
      <div
        role="group"
        aria-label={t('common.language')}
        className={`inline-flex items-center rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-1 shadow-sm ${className}`}
      >
        <button
          type="button"
          onClick={() => setLanguage('fr')}
          aria-pressed={language === 'fr'}
          title={t('common.french')}
          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
            language === 'fr'
              ? 'bg-primary-600 text-white shadow'
              : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <span className="text-base leading-none" aria-hidden="true">{FLAG_FR}</span>
          <span>FR</span>
        </button>
        <button
          type="button"
          onClick={() => setLanguage('en')}
          aria-pressed={language === 'en'}
          title={t('common.english')}
          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
            language === 'en'
              ? 'bg-primary-600 text-white shadow'
              : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <span className="text-base leading-none" aria-hidden="true">{FLAG_EN}</span>
          <span>EN</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      title={language === 'fr' ? t('common.english') : t('common.french')}
      aria-label={t('common.language')}
      className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors ${className}`}
    >
      <span className="text-xl leading-none" aria-hidden="true">
        {language === 'fr' ? FLAG_FR : FLAG_EN}
      </span>
      <span className="text-xs font-semibold uppercase tracking-wide">
        {language}
      </span>
    </button>
  );
};

export default LanguageToggle;
