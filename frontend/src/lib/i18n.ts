/**
 * Bilingual UI copy for GDCMS.
 *
 * Burmese remains the canonical source string so existing call sites stay
 * readable. `t()` resolves the active locale and preserves technical terms in
 * English in both locales. Backend validation/conflict messages are always
 * passed through verbatim by the API layer.
 */
import {
  type Locale,
  readLocale,
  writeLocale,
} from './localeStorage';
import { GENERATED_EN_TRANSLATIONS } from './en-translations';
import { WORKFLOW_EN_TRANSLATIONS } from './workflow-translations';
import { SECURITY_EN_TRANSLATIONS } from './security-translations';

/**
 * Explicit workflow copy is merged before the generated table so reviewed
 * Phase 4 strings always win over extracted legacy/generated entries.
 */
export const EN_TRANSLATIONS: Record<string, string> = {
  ...GENERATED_EN_TRANSLATIONS,
  ...WORKFLOW_EN_TRANSLATIONS,
  ...SECURITY_EN_TRANSLATIONS,
};

const MM_COPY = {
  productName: 'GDCMS',
  productFullName:
    'Government Document & Case Management System',
  documentControl: 'စာရွက်စာတမ်း ထိန်းချုပ်မှု',
  workspace: 'လုပ်ငန်းခွင်',
  primaryNavigation: 'မူလ လမ်းကြောင်း',
  breadcrumb: 'လမ်းညွှန် လမ်းကြောင်း',
  quickAccess: 'လျှင်မြန်စွာ ဝင်ရောက်ရန်',
  accountSession: 'အကောင့်ဝင်ရောက်မှုအခြေအနေ',
  closeNavigation: 'လမ်းကြောင်း ပိတ်ရန်',
  toggleNavigation: 'လမ်းကြောင်း ဖွင့်/ပိတ်ရန်',
  openAccountMenu: 'အကောင့်မီနူး ဖွင့်ရန်',
  signedInAs: 'အကောင့်ဝင်ထားသူ',
  noEmail: 'အီးမေးလ် မရှိသေးပါ',
  sessionExpires: 'အကောင်ဝင်ရောက်မှု သက်တမ်းကုန်မည့်အချိန်',
  logout: 'အကောင့်ထွက်ရန်',
  signIn: 'အကောင့်ဝင်ရန်',
  signingIn: 'အကောင့်ဝင်နေသည်…',
  welcomeBack: 'ပြန်လည်ကြိုဆိုပါသည်',
  signInSubtitle: 'ဆက်လက်လုပ်ဆောင်ရန် သင့်အကောင့်ဖြင့် ဝင်ရောက်ပါ။',
  authFooter: 'အခွင့်ပြုထားသော အစိုးရဝန်ထမ်းများအတွက်သာ ဖြစ်ပါသည်။ ဝင်ရောက်မှုအားလုံး မှတ်တမ်းတင်ထားပါသည်။',

  active: 'အသက်ဝင်',
  inactive: 'အသက်မဝင်',
  yes: 'ဟုတ်ပါသည်',
  no: 'မဟုတ်ပါ',
  unknown: 'မသိရှိပါ',
  none: 'မရှိပါ',
  actions: 'လုပ်ဆောင်ချက်များ',
  view: 'ကြည့်ရှုရန်',
  create: 'ဖန်တီးရန်',
  update: 'ပြင်ဆင်ရန်',
  save: 'သိမ်းဆည်းရန်',
  cancel: 'ပယ်ဖျက်ရန်',
  confirm: 'အတည်ပြုရန်',
  close: 'ပိတ်ရန်',
  back: 'နောက်သို့',
  refresh: 'Refesh ပြုလုပ်ရန်',
  resubmit: 'ပြန်လည်တင်ပြရန်',
  resubmissionReason: 'ပြန်လည်တင်ပြရန် အကြောင်းပြချက်',
  retry: 'ထပ်ကြိုးစားရန်',
  reason: 'အကြောင်းပြချက်',
  notes: 'မှတ်ချက်',
  status: 'အခြေအနေ',
  date: 'ရက်စွဲ',
  time: 'အချိန်',
  page: 'စာမျက်နှာ',
  rowsPerPage: 'တစ်မျက်နှာလျှင် အရေအတွက်',
  fromDate: 'စတင်ရက် (UTC)',
  toDate: 'ကုန်ဆုံးရက် (UTC)',
  clearDates: 'ရက်စွဲများ ရှင်းလင်းရန်',
  allDates: 'ရက်စွဲအားလုံး',
  noRecords: 'မှတ်တမ်းမရှိပါ',
  showingRange: 'ပြသနေသည်',
  noRecordsDescription: 'ဤနေရာတွင် မှတ်တမ်းများ ပြသပါမည်။',
  loadingRecords: 'မှတ်တမ်းတင်နေသည်',
  loadErrorTitle: 'အချက်အလက် မတင်နိုင်ပါ',
  actionFailedTitle: 'လုပ်ဆောင်ချက် မအောင်မြင်ပါ',
  sessionEnded: 'ခွင့်ပြုချက် ပယ်ဖျက်ခံရသည်',
  sessionEndedMessage: 'အသုံးပြုခွင့် သက်တမ်းကုန်ပါသည်။ ထပ်မံဝင်ရောက်ပါ။',
  signedOut: 'အကောင့်ထွက်ပြီး',
  signedOutMessage: 'လုံခြုံစွာ အကောင့်ထွက်ပြီး ဖြစ်ပါသည်။',
  readOnlyView: 'ဖတ်ရှုရုံသာ',
  safeProjectionNote:
    'ဤမှတ်တမ်းတွင် လုံခြုံသော အသုံးပြုသူ အချက်အလက်များသာ ပါဝင်ပါသည်။ စကားဝှက်၊ တိုကင်နှင့် အတွင်းလုံခြုံရေး အချက်အလက်များ မပါဝင်ပါ။',
  scopeProtected:
    'ဌာန၊ ဌာနခွဲ၊ တာဝန်ခွဲဝေမှုနှင့် အမျိုးအစားခွဲခြားမှု စည်းမျဉ်းများကို စနစ်မှ အတည်ပြုပါသည်။',
  outsideRoutineOperations: 'ပုံမှန်လုပ်ငန်းစဉ်အပြင်',
  restrictedByScope: 'လမ်းညွှန်ချက်အတိုင်း ကန့်သတ်ထားသည်',
  classificationRestricted: 'လျှို့ဝှက်အမျိုးအစားအလိုက် ကန့်သတ်ထားသည်',
  caseType: 'အမှုတွဲဖိုင်အမျိုးအစား',
  caseNumber: 'အမှုတွဲဖိုင်နံပါတ်',
  caseSequence: 'အမှုတွဲဖိုင် အစဉ်နံပါတ်',
  caseNumberingYear: 'နှစ်အလိုက်အမှုတွဲဖိုင်နံပါတ်',
  fileNumber: 'ဖိုင်နံပါတ်',
  fileSequence: 'ဖိုင်အစဉ်နံပါတ်',
  workflowStatus: 'လုပ်ငန်းစဉ် အခြေအနေ',
  fileDueDate: 'နောက်ဆုံးရက်',
  dueDateHistory: 'သတ်မှတ်ရက် မှတ်တမ်း',
  classification: 'အမျိုးအစားခွဲခြားမှု',
  ocrStatus: 'OCR အခြေအနေ',
  ocrExtractedText: 'OCR ထုတ်ယူထားသော စာသား',
  ocrCompletedAt: 'OCR ပြီးဆုံးချိန်',
  ocrError: 'OCR အမှား',
  sourceOfTruth: 'မူရင်း အမှန်တရား',
  returnedDecision: 'ပြန်လွှဲထားသော ဆုံးဖြတ်ချက်',
} as const;

const MM_ROLE_CONTEXT: Record<string, { title: string; note: string }> = {
  system_administrator: {
    title: 'System Administrator',
    note: 'ဖွဲ့စည်းပုံ သတ်မှတ်ခြင်းနှင့် စနစ်လုပ်ငန်းများအတွက် ဖြစ်ပါသည်။ ပုံမှန် အမှုလုပ်ဆောင်မှုများအတွက် သီးခြား ခွင့်ပြုချက် လိုအပ်နိုင်ပါသည်။',
  },
  executive_officer: {
    title: 'Executive Officer',
    note: 'ကြီးကြပ်မှုနှင့် ဆုံးဖြတ်ချက်အတွက် ဖြစ်ပါသည်။ ဌာနနှင့် အမျိုးအစားခွဲခြားမှု စည်းမျဉ်းများက လမ်းညွှန်ပါသည်။',
  },
  assistant_secretary: {
    title: 'Assistant Secretary',
    note: 'သတ်မှတ်ထားသော ဌာနအား စီမံခန့်ခွဲနိုင်ပါသည်။',
  },
  officer: {
    title: 'Officer',
    note: 'တာဝန်ပေးထားသော ဌာနနှင့် ဌာနခွဲအတွင်းသာ အမှုများ ကိုင်တွယ်နိုင်ပါသည်။',
  },
  staff: {
    title: 'Staff',
    note: 'မိမိအား တာဝန်ပေးထားသည့် Section ဌာနစိတ်အတွင်းသာ လုပ်ဆောင်နိုင်ပါသည်။',
  },
};

/** Technical vocabulary is never translated, in either locale. */
const PRESERVED_TERMS: Record<string, string> = {
  'စနစ်စီမံအုပ်ချုပ်သူ': 'System Administrator',
  'အကြီးအကဲ': 'Executive Officer',
  'လက်ထောက်အတွင်းဝန်': 'Assistant Secretary',
  'ဦးစီးအရာရှိ': 'Officer',
  'အမှုကိုင်': 'Staff',
  'ဌာန': 'Department',
  'ဌာနခွဲ': 'Section',
  'စနစ်အတွင်းအဆင့်သတ်မှတ်ချက်': 'Role',
  'အခြေအနေ': 'Status',
};

let activeLocale: Locale = readLocale();
const listeners = new Set<() => void>();

export function getLocale(): Locale {
  return activeLocale;
}

export function setLocale(locale: Locale): void {
  if (activeLocale === locale) {
    return;
  }
  activeLocale = locale;
  writeLocale(locale);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'en' ? 'en' : 'my';
    document.title = t('GDCMS — အကောင့်ဝင်ရန်');
  }
  listeners.forEach((listener) => listener());
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type TranslationVars = Record<
  string,
  string | number | boolean | null | undefined
>;

export function t(source: string, vars?: TranslationVars): string {
  const preserved = PRESERVED_TERMS[source];
  let value = preserved ?? (activeLocale === 'en' ? EN_TRANSLATIONS[source] ?? source : source);
  if (vars) {
    value = value.replace(/\{(\w+)\}/g, (_match, key: string) => {
      const replacement = vars[key];
      return replacement === undefined || replacement === null
        ? ''
        : String(replacement);
    });
  }
  return value;
}

/** Lazily translates values of a flat label map on every property access. */
export function localizeMap<T extends Record<string, string>>(map: T): T {
  return new Proxy(map, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      return typeof value === 'string' ? t(value) : value;
    },
  });
}

/** Lazily translates `{ title, note }` maps used by role notices. */
export function localizeNoticeMap<
  T extends Record<string, { title: string; note: string }>,
>(map: T): T {
  return new Proxy(map, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (value && typeof value === 'object' && 'title' in value && 'note' in value) {
        return { title: t(value.title), note: t(value.note) };
      }
      return value;
    },
  });
}

export const COPY = new Proxy(MM_COPY, {
  get(target, property, receiver) {
    const value = Reflect.get(target, property, receiver);
    return typeof value === 'string' ? t(value) : value;
  },
}) as { readonly [K in keyof typeof MM_COPY]: string };

export const ROLE_CONTEXT = localizeNoticeMap(MM_ROLE_CONTEXT);
