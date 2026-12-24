import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AppLanguage = 'hi' | 'en';

export type LocalizedText = {
  hi: string;
  en: string;
};

const GLOBAL_LANG_KEY = 'rudra:lang';

function getUidLangKey(uid: string): string {
  return `rudra:lang:${uid}`;
}

function readStoredLanguage(uid?: string | null): AppLanguage {
  try {
    if (uid) {
      const scoped = localStorage.getItem(getUidLangKey(uid));
      if (scoped === 'hi' || scoped === 'en') return scoped;
    }
    const global = localStorage.getItem(GLOBAL_LANG_KEY);
    if (global === 'hi' || global === 'en') return global;
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return 'hi';
}

type LanguageContextValue = {
  lang: AppLanguage;
  setLang: (next: AppLanguage, uid?: string | null) => void;
  toggleLang: (uid?: string | null) => void;
  syncLanguageForUser: (uid: string | null) => void;
  t: (text: LocalizedText) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => readStoredLanguage(null));
  const [activeUid, setActiveUid] = useState<string | null>(null);

  const setLang = useCallback(
    (next: AppLanguage, uid?: string | null) => {
      setLangState(next);
      const targetUid = uid !== undefined ? uid : activeUid;
      try {
        localStorage.setItem(GLOBAL_LANG_KEY, next);
        if (targetUid) {
          localStorage.setItem(getUidLangKey(targetUid), next);
        }
      } catch {
        // Ignore storage write errors
      }
    },
    [activeUid]
  );

  const toggleLang = useCallback(
    (uid?: string | null) => {
      setLang(lang === 'hi' ? 'en' : 'hi', uid);
    },
    [lang, setLang]
  );

  const syncLanguageForUser = useCallback((uid: string | null) => {
    setActiveUid(uid);
    if (uid) {
      setLangState(readStoredLanguage(uid));
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (text: LocalizedText) => (lang === 'en' ? text.en : text.hi),
    [lang]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      syncLanguageForUser,
      t,
    }),
    [lang, setLang, toggleLang, syncLanguageForUser, t]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
