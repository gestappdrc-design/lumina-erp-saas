import React from 'react';
import { Mail, Globe } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * Official WhatsApp glyph (simple-icons style).
 */
const WhatsAppIcon: React.FC<{ size?: number; className?: string }> = ({ size = 18, className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="#25D366"
    className={className}
    aria-hidden="true"
  >
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.58-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.71.306 1.263.489 1.695.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
  </svg>
);

/**
 * Gest'App branding footer displayed on login pages.
 * Shows the company logo, WhatsApp number, email and website.
 */
export const GestAppFooter: React.FC = () => {
  const { t } = useLanguage();
  return (
    <div className="mt-6 w-full max-w-3xl mx-auto animate-in fade-in delay-700">
      <div className="bg-white/70 dark:bg-gray-800/70 backdrop-blur-sm border border-gray-200 dark:border-gray-700 rounded-2xl shadow-lg px-6 py-5 flex flex-col sm:flex-row items-center gap-5">
        {/* Logo */}
        <div className="flex-shrink-0">
          <img
            src="/gestapp-logo.png"
            alt="Gest'App Sarl"
            className="w-20 h-20 object-contain"
            onError={(e) => {
              // Fallback to the bundled SVG logo if the PNG is missing
              const img = e.currentTarget as HTMLImageElement;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = '/gestapp-logo.svg';
              } else {
                img.style.display = 'none';
              }
            }}
          />
        </div>

        {/* Company info */}
        <div className="flex-1 text-center sm:text-left">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t('footer.poweredBy')}
          </p>
          <p className="text-base font-bold text-gray-900 dark:text-white">
            Gest'App Sarl <span className="text-xs font-normal text-gray-500 dark:text-gray-400">— {t('footer.tagline')}</span>
          </p>

          <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-x-5 gap-y-2 text-sm">
            <a
              href="https://wa.me/243828595594"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors"
            >
              <WhatsAppIcon size={18} />
              <span>+243 828 595 594</span>
              <span aria-hidden="true">💬</span>
            </a>

            <a
              href="mailto:gestapp.drc@gmail.com"
              className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
            >
              <Mail size={16} />
              gestapp.drc@gmail.com
            </a>

            <a
              href="https://www.gestapp-drc.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-purple-600 hover:text-purple-700 dark:text-purple-400 dark:hover:text-purple-300 transition-colors"
            >
              <Globe size={16} />
              www.gestapp-drc.com
            </a>
          </div>
        </div>
      </div>

      <p className="mt-3 text-center text-xs text-gray-500 dark:text-gray-400">
        © {new Date().getFullYear()} Gest'App Sarl. {t('footer.rights')}
      </p>
    </div>
  );
};

export default GestAppFooter;
