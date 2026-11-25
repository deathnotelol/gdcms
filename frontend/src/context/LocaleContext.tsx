import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  getLocale,
  setLocale as persistLocale,
  subscribeLocale,
  t as translate,
  type TranslationVars,
} from '../lib/i18n';
import type { Locale } from '../lib/localeStorage';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (source: string, vars?: TranslationVars) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getLocale);

  useEffect(() => subscribeLocale(() => setLocaleState(getLocale())), []);

  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'my';
  }, [locale]);

  const selectLocale = useCallback((next: Locale) => persistLocale(next), []);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale: selectLocale, t: translate }),
    [locale, selectLocale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error('useLocale must be used within LocaleProvider');
  }
  return context;
}
