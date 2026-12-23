import { Languages } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

type LanguageToggleProps = {
  uid?: string | null;
  compact?: boolean;
  className?: string;
};

export default function LanguageToggle({
  uid,
  compact = false,
  className = '',
}: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language Switcher"
      className={`inline-flex items-center rounded-lg border border-slate-700/80 bg-[#0b111d] p-0.5 shrink-0 ${className}`}
    >
      {!compact && (
        <span className="hidden sm:inline-flex items-center justify-center pl-2 pr-1 text-slate-400">
          <Languages className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      )}
      <button
        type="button"
        onClick={() => setLang('hi', uid)}
        aria-pressed={lang === 'hi'}
        className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
          lang === 'hi'
            ? 'bg-blue-600 text-white'
            : 'text-slate-400 hover:text-slate-100'
        }`}
      >
        हिंदी
      </button>
      <button
        type="button"
        onClick={() => setLang('en', uid)}
        aria-pressed={lang === 'en'}
        className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
          lang === 'en'
            ? 'bg-blue-600 text-white'
            : 'text-slate-400 hover:text-slate-100'
        }`}
      >
        EN
      </button>
    </div>
  );
}
