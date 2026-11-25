export type Locale = 'en' | 'mm';

const LOCALE_KEY = 'gdcms.ui.locale';

/** Mirrors authStorage: defensive reads, no throwing in restricted browsers. */
export function readLocale(): Locale {
  try {
    const value = localStorage.getItem(LOCALE_KEY);
    return value === 'en' || value === 'mm' ? value : 'mm';
  } catch {
    return 'mm';
  }
}

export function writeLocale(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // Ignore storage failures; the in-memory locale still works.
  }
}

export function clearLocale(): void {
  try {
    localStorage.removeItem(LOCALE_KEY);
  } catch {
    // Ignore storage failures.
  }
}
