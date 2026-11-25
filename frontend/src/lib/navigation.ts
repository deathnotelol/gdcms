import { localizeMap, t } from './i18n';

/** Role codes seeded by the backend and carried in the login response. */
export const ROLE_CODES = [
  'system_administrator',
  'executive_officer',
  'assistant_secretary',
  'officer',
  'staff',
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export const ROLE_LABELS: Record<RoleCode, string> = localizeMap({
  system_administrator: 'System Administrator',
  executive_officer: 'Executive Officer',
  assistant_secretary: 'Assistant Secretary',
  officer: 'Officer',
  staff: 'Staff',
});

export type IconName =
  | 'dashboard'
  | 'organization'
  | 'users'
  | 'cases'
  | 'documents'
  | 'submissions'
  | 'security'
  | 'roles'
  | 'menu'
  | 'logout'
  | 'chevron'
  | 'check'
  | 'shield'
  | 'inbox'
  | 'plus'
  | 'edit'
  | 'eye'
  | 'activate'
  | 'deactivate'
  | 'search'
  | 'refresh';

export type NavItemId =
  | 'dashboard'
  | 'organization'
  | 'users'
  | 'roles'
  | 'cases'
  | 'documents'
  | 'archive'
  | 'submissions'
  | 'security';

export type NavGroupId =
  | 'workspace'
  | 'operations'
  | 'organization'
  | 'administration';

export interface NavGroup {
  id: NavGroupId;
  label: string;
}

const RAW_NAV_GROUPS: readonly NavGroup[] = [
  { id: 'workspace', label: 'အကျဉ်းချုပ်' },
  { id: 'operations', label: 'လုပ်ငန်းဆောင်ရွက်မှု' },
  { id: 'organization', label: 'ဖွဲ့စည်းပုံ စီမံခန့်ခွဲမှု' },
  { id: 'administration', label: 'စနစ် စီမံခန့်ခွဲမှု' },
];

/** Same live-translation pattern as NAV_ITEMS below. */
export const NAV_GROUPS: readonly NavGroup[] = RAW_NAV_GROUPS.map((group) =>
  new Proxy(group, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      return typeof value === 'string' ? t(value) : value;
    },
  }),
);

export interface NavItem {
  id: NavItemId;
  label: string;
  shortLabel: string;
  path: string;
  description: string;
  icon: IconName;
  group: NavGroupId;
  roles: readonly RoleCode[];
  step?: number;
  capabilities: readonly string[];
  accessNote: string;
  /** Future phases remain routable but are hidden from the Phase 4 sidebar. */
  hidden?: boolean;
}

const ALL_ROLES: readonly RoleCode[] = ROLE_CODES;
const OVERSIGHT_ROLES: readonly RoleCode[] = [
  'system_administrator',
  'executive_officer',
  'assistant_secretary',
];
const ADMIN_ROLES: readonly RoleCode[] = ['system_administrator'];

/**
 * Navigation is derived from the authenticated role code only. It is a UX
 * boundary, not a security boundary: the backend remains authoritative for
 * department, section, assignment, and classification enforcement.
 */
const RAW_NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'dashboard',
    label: t('အကျဉ်းချုပ်'),
    shortLabel: t('အကျဉ်းချုပ်'),
    path: '/dashboard',
    description: t("အကောင့်ဝင်ထားသော လုပ်ငန်းခွင်နှင့် မော်ဂျူး အဆင်သင့်မှု။"),
    icon: 'dashboard',
    group: 'workspace',
    roles: ALL_ROLES,
    capabilities: [t("အစည်းအဝေး အကျဉ်းချုပ်"), t("အခန်းကဏ္ဍအလိုက် လင့်ခ်များ")],
    accessNote: t("အကောင့်ဝင်ထားသော အသုံးပြုသူအားလုံးအတွက် ရနိုင်ပါသည်။"),
  },
  {
    id: 'organization',
    label: t('ဖွဲ့စည်းပုံ စီမံခန့်ခွဲမှု'),
    shortLabel: t('ဖွဲ့စည်းပုံ'),
    path: '/organization',
    description: t("ဌာနများ၊ ဌာနခွဲများ၊ ဝန်ထမ်းတာဝန်ခွဲဝေမှုနှင့် ခွင့်ပြုချက်များ။"),
    icon: 'organization',
    group: 'organization',
    roles: [
      'system_administrator',
      'assistant_secretary',
      'officer',
      'staff',
    ],
    step: 2,
    capabilities: [
      t("ဌာနခွဲ တာဝန်ခွဲဝေမှု"),
      t("ဌာန တာဝန်ခွဲဝေမှု"),
      t("အတွင်းရေးမှူး သတ်မှတ်မှု"),
      t("တာဝန်ခွဲဝေ တောင်းဆိုမှုများ"),
    ],
    accessNote:
      t("အခန်းကဏ္ဍအလိုက် မြင်ကွင်းများ ကန့်သတ်ထားပါသည်။ ဖန်တီးခြင်းနှင့် လွှဲပြောင်းခြင်းကို ဆာဗာမှ စီမံပါသည်။"),
  },
  {
    id: 'users',
    label: t('အသုံးပြုသူများ'),
    shortLabel: t('အသုံးပြုသူများ'),
    path: '/users',
    description: t("အသုံးပြုသူ မှတ်ပုံတင်ခြင်း၊ Role သတ်မှတ်ခြင်းနှင့် Status စီမံခြင်း။"),
    icon: 'users',
    group: 'administration',
    roles: ADMIN_ROLES,
    step: 2,
    capabilities: [
      t("အသုံးပြုသူ စာရင်း"),
      t("Role သတ်မှတ်မှု"),
      t("Status ပြောင်းလဲမှု"),
    ],
    accessNote:
      t("စီမံအုပ်ချုပ်သူသာ ဝင်ရောက်နိုင်ပါသည်။ လုပ်ဆောင်ချက်တိုင်းကို ဆာဗာမှ အတည်ပြုပါသည်။"),
  },
  {
    id: 'roles',
    label: t('အခန်းကဏ္ဍများ'),
    shortLabel: t('အခန်းကဏ္ဍများ'),
    path: '/roles',
    description: t("စနစ်တွင် သတ်မှတ်ထားသော အခန်းကဏ္ဍများနှင့် ၎င်းတို့ကို အသုံးပြုသူများ။"),
    icon: 'roles',
    group: 'administration',
    roles: ADMIN_ROLES,
    step: 2,
    capabilities: [
      t("အခန်းကဏ္ဍ စာရင်း"),
      t("အခန်းကဏ္ဍ အသေးစိတ်"),
      t("ဖတ်ရှုရုံသာ မူလအချက်အလက်"),
    ],
    accessNote:
      t("Roles များကို စနစ်က သတ်မှတ်ပါသည်။ ဆာဗာတွင် ပြင်ဆင်ခွင့်မရှိသေးပါ။"),
  },
  {
    id: 'cases',
    label: t('အမှု စီမံခန့်ခွဲမှု'),
    shortLabel: t('အမှုများ'),
    path: '/cases',
    description: t("အမှုများနှင့် အမှုဖိုင်များကို မှတ်ပုံတင်ပြီး လမ်းကြောင်းခွဲခြား စီမံပါ။"),
    icon: 'cases',
    group: 'operations',
    roles: ALL_ROLES,
    step: 3,
    capabilities: [
      t("အမှုစာရင်း"),
      t("အမှုဖိုင်များ"),
      t("တာဝန်ခွဲဝေ နယ်နိမိတ်"),
      t("အမှု မှတ်တမ်း"),
    ],
    accessNote:
      t("ဌာန၊ ဌာနခွဲနှင့် တာဝန်ခွဲဝေမှု အတိုင်း ဆာဗာမှ ဝင်ရောက်ခွင့်ကို ကန့်သတ်ပါသည်။"),
  },
  {
    id: 'documents',
    label: t('စာရွက်စာတမ်း မော်ကွန်း'),
    shortLabel: t('စာရွက်စာတမ်း မော်ကွန်း'),
    path: '/documents',
    description: t("အဝင်စာများကို မှတ်ပုံတင်ပြီး အမှုဖိုင်နှင့် ချိတ်ဆက်ထားသော စာရွက်စာတမ်းများကို စီမံပါ။"),
    icon: 'documents',
    group: 'operations',
    roles: ALL_ROLES,
    step: 4,
    capabilities: [
      t("အဝင်စာများ"),
      t("စာရွက်စာတမ်း အပ်လုဒ်လုပ်ရန်"),
      t("မပြောင်းလဲနိုင်သော Version များ"),
      t("လုံခြုံသော ရယူမှု"),
    ],
    accessNote:
      t("အလွန်လျှို့ဝှက် အဆင့်ရှိသော အချက်အလက်များကို စနစ်စီမံအုပ်ချုပ်သူများပင် ကျော်လွန်၍ မရနိုင်ပါ။"),
  },
  {
    id: 'archive',
    label: t('စာရွက်စာတမ်း ရှာဖွေမှု'),
    shortLabel: t('စာရွက်စာတမ်း ရှာဖွေမှု'),
    path: '/archive',
    description: t("အမှုနံပါတ်၊ အမှုဖိုင်နံပါတ်၊ ခေါင်းစဉ် သို့မဟုတ် မူရင်းဖိုင်အမည်ဖြင့် စာရွက်စာတမ်းများကို ရှာပါ။"),
    icon: 'documents',
    group: 'operations',
    roles: ALL_ROLES,
    step: 4,
    capabilities: [
      t("အမှုနံပါတ်ဖြင့် ရှာဖွေရန်"),
      t("အမှုဖိုင်နံပါတ်ဖြင့် ရှာဖွေရန်"),
      t("မူရင်း ဖိုင်အမည်"),
      t("Version မှတ်တမ်း"),
    ],
    accessNote:
      t("ရှာဖွေမှုနှင့် ရလဒ်များကို ဆာဗာမှ ဌာန၊ ဌာနခွဲနှင့် Classification အတိုင်း ကန့်သတ်ပါသည်။"),
  },
  {
    id: 'submissions',
    label: t('တင်သွင်းမှုများ'),
    shortLabel: t('တင်သွင်းမှုများ'),
    path: '/submissions',
    description: t("တင်သွင်းမှုများကို လမ်းကြောင်းခွဲပြီး မျိုးရိုးနှင့် ပြန်လည်တင်ပြမှု မှတ်တမ်းများ စီမံပါ။"),
    icon: 'submissions',
    group: 'operations',
    roles: ALL_ROLES,
    step: 5,
    hidden: true,
    capabilities: [
      t("တင်သွင်းမှု လမ်းကြောင်းခွဲခြားမှု"),
      t("မျိုးရိုး မှတ်တမ်း"),
      t("ပြန်လည်တင်ပြခြင်း"),
    ],
    accessNote:
      t("မော်ကွန်း ပြောင်းလဲမှုများကို အခန်းကဏ္ဍ အခြေပြု စည်းမျဉ်းများက ကန့်သတ်ထားပါသည်။"),
  },
  {
    id: 'security',
    label: t('ကြီးကြပ်ရေးနှင့် စာရင်းစစ်'),
    shortLabel: t('ကြီးကြပ်ရေးနှင့် စာရင်းစစ်'),
    path: '/security',
    description: t("လုံခြုံရေး အဖြစ်အပျက်များ၊ စာရင်းစစ် ထုတ်ယူမှုများနှင့် မှန်ကန်မှု စစ်ဆေးချက်များ။"),
    icon: 'security',
    group: 'administration',
    roles: OVERSIGHT_ROLES,
    step: 6,
    hidden: true,
    capabilities: [
      t("လုံခြုံရေး အဖြစ်အပျက်များ"),
      t("စာရင်းစစ် ထုတ်ယူမှု"),
      t("မှန်ကန်မှု စစ်ဆေးချက်"),
      t("အဖြစ်အပျက် စည်းမျဉ်းများ"),
    ],
    accessNote:
      t("ကြီးကြပ်ရေး အခန်းကဏ္ဍများသာ မြင်ရပါသည်။ လုပ်ဆောင်ချက်တစ်ခုချင်းစီကို ဆာဗာမှ ထပ်မံစစ်ဆေးပါသည်။"),
  },
];

/** Proxy keeps labels live when the EN/MM locale changes at runtime. */
export const NAV_ITEMS: readonly NavItem[] = RAW_NAV_ITEMS.map((item) =>
  new Proxy(item, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (property === 'capabilities' && Array.isArray(value)) {
        return value.map((entry) => t(entry));
      }
      return typeof value === 'string' ? t(value) : value;
    },
  }),
);

export function isRoleCode(value: string | null | undefined): value is RoleCode {
  return Boolean(value && ROLE_CODES.includes(value as RoleCode));
}

export function formatRoleLabel(roleCode: string | null | undefined): string {
  return isRoleCode(roleCode) ? ROLE_LABELS[roleCode] : 'Role unknown';
}

export function getNavigationForRole(
  roleCode: string | null | undefined,
): NavItem[] {
  if (!isRoleCode(roleCode)) {
    return NAV_ITEMS.filter((item) => item.id === 'dashboard');
  }
  return NAV_ITEMS.filter(
    (item) => !item.hidden && item.roles.includes(roleCode),
  );
}

export function getNavItem(id: NavItemId): NavItem {
  const item = NAV_ITEMS.find((candidate) => candidate.id === id);
  if (!item) {
    throw new Error(`Unknown navigation item: ${id}`);
  }
  return item;
}

export function getNavItemByPath(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.path === pathname);
}

export function rolesForPath(pathname: string): readonly RoleCode[] | undefined {
  return getNavItemByPath(pathname)?.roles;
}

export interface BreadcrumbContext {
  label: string;
  to?: string;
}

/** Workflow-aware breadcrumbs; the server still decides what may be opened. */
export function breadcrumbsForPath(pathname: string): BreadcrumbContext[] {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const root: BreadcrumbContext = { label: t('GDCMS'), to: '/dashboard' };
  const item = getNavItemByPath(normalized);

  if (!item || item.id === 'dashboard') {
    return [root];
  }

  const group = NAV_GROUPS.find((candidate) => candidate.id === item.group);
  const crumbs: BreadcrumbContext[] = [root];
  if (group && group.id !== 'workspace') {
    crumbs.push({ label: group.label });
  }
  crumbs.push({ label: item.label });
  return crumbs;
}
