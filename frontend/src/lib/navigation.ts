import { getCaseDetailLabel } from './caseDetailTitle';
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
  | 'case-files'
  | 'case-types'
  | 'incoming-letters'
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
const ORGANIZATION_ROLES: readonly RoleCode[] = [
  'system_administrator',
  'assistant_secretary',
  'officer',
  'staff',
];
const ORGANIZATION_SECTION_ROLES: readonly RoleCode[] = [
  'system_administrator',
  'assistant_secretary',
];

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
    capabilities: [
      t("အခန်းကဏ္ဍအလိုက် အချက်အလက် အကျဉ်းချုပ်"),
      t("ခွင့်ပြုထားသော လုပ်ငန်းခွင် လင့်ခ်များ"),
      t("မပြီးဆုံးသော မော်ဂျူးများအတွက် ရိုးသားသော placeholder"),
    ],
    accessNote:
      t("အခန်းကဏ္ဍအလိုက် မြင်ကွင်း ကန့်သတ်ထားပါသည်။ ဆာဗာမှ နယ်နိမိတ်ကို အတည်ပြုပါသည်။"),
  },
  {
    id: 'organization',
    label: t('ဖွဲ့စည်းပုံ စီမံခန့်ခွဲမှု'),
    shortLabel: t('ဖွဲ့စည်းပုံ'),
    path: '/organization',
    description: t("ဌာနများ၊ ဌာနခွဲများ၊ ဝန်ထမ်းတာဝန်ခွဲဝေမှုနှင့် ခွင့်ပြုချက်များ။"),
    icon: 'organization',
    group: 'organization',
    roles: ORGANIZATION_ROLES,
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
    description: t("အမှုများကို မှတ်ပုံတင်၊ တာဝန်ခွဲဝေ၊ အခြေအနေ ပြောင်းလဲပြီး မှတ်တမ်းများ စီမံပါ။"),
    icon: 'cases',
    group: 'operations',
    roles: ALL_ROLES,
    step: 3,
    capabilities: [
      t("အမှုစာရင်း"),
      t("တာဝန်ခွဲဝေ နယ်နိမိတ်"),
      t("အမှု မှတ်တမ်း"),
    ],
    accessNote:
      t("ဌာန၊ ဌာနခွဲနှင့် တာဝန်ခွဲဝေမှု အတိုင်း ဆာဗာမှ ဝင်ရောက်ခွင့်ကို ကန့်သတ်ပါသည်။"),
  },
  {
    id: 'case-files',
    label: t('အမှုဖိုင် စီမံခန့်ခွဲမှု'),
    shortLabel: t('အမှုဖိုင်များ'),
    path: '/case-files',
    description: t("အမှုဖိုင်များကို သီးခြား မှတ်ပုံတင်၊ ပြင်ဆင်၊ အခြေအနေ ပြောင်းလဲပြီး မိဘအမှုနှင့် ချိတ်ဆက်မှုကို ကြည့်ရှုပါ။"),
    icon: 'inbox',
    group: 'operations',
    roles: ALL_ROLES,
    step: 3,
    capabilities: [
      t("အမှုဖိုင် မှတ်တမ်း"),
      t("အမှုဖိုင် အခြေအနေ"),
      t("မိဘအမှု"),
    ],
    accessNote:
      t("ဌာန၊ ဌာနခွဲနှင့် တာဝန်ခွဲဝေမှု အတိုင်း ဆာဗာမှ ဝင်ရောက်ခွင့်ကို ကန့်သတ်ပါသည်။"),
  },
  {
    id: 'case-types',
    label: t('အမှုအမျိုးအစား စီမံခန့်ခွဲမှု'),
    shortLabel: t('အမှုအမျိုးအစားများ'),
    path: '/case-types',
    description: t("အမှုအမျိုးအစားများကို ဌာနအလိုက် ပြင်ဆင်ပြီး အသက်ဝင်/မဝင် အခြေအနေကို စီမံပါ။"),
    icon: 'roles',
    group: 'operations',
    roles: ALL_ROLES,
    step: 3,
    capabilities: [
      t("အမှုအမျိုးအစား မှတ်တမ်း"),
      t("ဌာနအလိုက် နယ်နိမိတ်"),
      t("အသက်ဝင် အမှုအမျိုးအစားများ"),
    ],
    accessNote:
      t("အရာရှိနှင့် စနစ်စီမံအုပ်ချုပ်သူများသာ ပြင်ဆင်နိုင်ပါသည်။ ဝင်ရောက်ခွင့်ကို ဆာဗာမှ အတည်ပြုပါသည်။"),
  },
  {
    id: 'incoming-letters',
    label: t('အဝင်စာ စီမံခန့်ခွဲမှု'),
    shortLabel: t('အဝင်စာများ'),
    path: '/incoming-letters',
    description: t('လက်ခံရရှိသော အဝင်စာများကို မှတ်ပုံတင်ပြီး သက်ဆိုင်ရာဌာန၊ ဌာနခွဲနှင့် အမှုသို့ ချိတ်ဆက်၍ လုပ်ငန်းလမ်းကြောင်း သတ်မှတ်နိုင်ပါသည်။'),
    icon: 'inbox',
    group: 'operations',
    roles: ALL_ROLES,
    step: 4,
    capabilities: [
      t('အဝင်စာ မှတ်တမ်း'),
      t('လမ်းကြောင်းခွဲခြင်း'),
      t('အခြေအနေမှတ်တမ်း'),
    ],
    accessNote:
      t("ဌာန၊ ဌာနခွဲနှင့် တာဝန်ခွဲဝေမှု အတိုင်း ဆာဗာမှ ဝင်ရောက်ခွင့်ကို ကန့်သတ်ပါသည်။"),
  },
  {
    id: 'documents',
    label: t('စာရွက်စာတမ်း မော်ကွန်း'),
    shortLabel: t('စာရွက်စာတမ်း မော်ကွန်း'),
    path: '/documents',
    description: t('အမှုဖိုင်နှင့် ချိတ်ဆက်ထားသော စာရွက်စာတမ်းများကို ရှာဖွေ၊ ကြည့်ရှုကာ Version မှတ်တမ်းနှင့် ဖိုင်ရယူမှုများကို စီမံနိုင်ပါသည်။'),
    icon: 'documents',
    group: 'operations',
    roles: ALL_ROLES,
    step: 4,
    capabilities: [
      t('စာရွက်စာတမ်း မှတ်တမ်း'),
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
    hidden: true,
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

/**
 * Every authenticated role now lands on its own role-scoped Dashboard. The
 * backend remains authoritative for the data each dashboard may display.
 */
export function getLandingPathForRole(
  roleCode: string | null | undefined,
): string {
  return isRoleCode(roleCode) ? '/dashboard' : '/profile';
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

export type OrganizationWorkspaceId =
  | 'departments-sections'
  | 'department-assignments'
  | 'section-assignments'
  | 'assistant-secretary-mappings'
  | 'assignment-requests';

export interface OrganizationWorkspace {
  id: OrganizationWorkspaceId;
  path: string;
  label: string;
  description: string;
  icon: IconName;
  roles: readonly RoleCode[];
}

/**
 * Dedicated Organization workspace metadata. The sidebar item remains the
 * single `/organization` entry; these paths only resolve page chrome such as
 * breadcrumbs, document titles, and landing-page cards.
 */
const RAW_ORGANIZATION_WORKSPACES: readonly OrganizationWorkspace[] = [
  {
    id: 'departments-sections',
    path: '/organization/departments-sections',
    label: t('ဌာနများနှင့် ဌာနခွဲများ'),
    description: t('ဌာန အချက်အလက်၊ ဌာနခွဲ သက်တမ်းစဉ်နှင့် ဝန်ထမ်း ပြင်ဆင်မှုအတွက် စီမံအုပ်ချုပ်ရေး လမ်းညွှန်ချက်။'),
    icon: 'organization',
    roles: ORGANIZATION_SECTION_ROLES,
  },
  {
    id: 'department-assignments',
    path: '/organization/department-assignments',
    label: t('ဌာန တာဝန်ခွဲဝေမှုများ'),
    description: t('UTC ရက်စွဲ စစ်ထုတ်မှုနှင့် လုံခြုံသော ဆောင်ရွက်သူ အချက်အလက်များ ပါဝင်သည့် စာမျက်နှာခွဲထားသော ဌာန တာဝန်ခွဲဝေမှု မှတ်တမ်းများ။'),
    icon: 'users',
    roles: ORGANIZATION_ROLES,
  },
  {
    id: 'section-assignments',
    path: '/organization/section-assignments',
    label: t('ဌာနခွဲ တာဝန်ခွဲဝေမှုများ'),
    description: t('ကနဦး ဝန်ထမ်းခွဲဝေမှု၊ တာဝန်ခံအရာရှိ မြင်ကွင်းနှင့် ပြည့်စုံသော တာဝန်ခွဲဝေမှု မှတ်တမ်း။'),
    icon: 'roles',
    roles: ORGANIZATION_ROLES,
  },
  {
    id: 'assistant-secretary-mappings',
    path: '/organization/assistant-secretary-mappings',
    label: t('လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှုများ'),
    description: t('စီမံအုပ်ချုပ်ရေး သတ်မှတ်ခြင်း၊ ပြန်လည်သတ်မှတ်ခြင်းနှင့် ဆုံးသပ်ခြင်းတို့ ပါဝင်သော ဌာန သတ်မှတ်မှု မှတ်တမ်း။'),
    icon: 'shield',
    roles: ORGANIZATION_ROLES,
  },
  {
    id: 'assignment-requests',
    path: '/organization/assignment-requests',
    label: t('တာဝန်ခွဲဝေမှု တောင်းဆိုချက်များ'),
    description: t('ဌာန၊ ဌာနခွဲနှင့် လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှု တောင်းဆိုချက်များ တင်သွင်းခြင်း၊ ပြန်လည်သုံးသပ်ခြင်းနှင့် ခြေရာခံခြင်း။'),
    icon: 'inbox',
    roles: ORGANIZATION_ROLES,
  },
];

/** Same live-translation pattern as NAV_ITEMS for locale switches. */
export const ORGANIZATION_WORKSPACES: readonly OrganizationWorkspace[] =
  RAW_ORGANIZATION_WORKSPACES.map((workspace) =>
    new Proxy(workspace, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'string' ? t(value) : value;
      },
    }),
  );

export const ORGANIZATION_SECTION_ROLE_CODES = ORGANIZATION_SECTION_ROLES;

export function getOrganizationWorkspace(
  id: OrganizationWorkspaceId,
): OrganizationWorkspace {
  const workspace = ORGANIZATION_WORKSPACES.find((item) => item.id === id);
  if (!workspace) {
    throw new Error(`Unknown Organization workspace: ${id}`);
  }
  return workspace;
}

export function getOrganizationWorkspaceByPath(
  pathname: string,
): OrganizationWorkspace | undefined {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return ORGANIZATION_WORKSPACES.find((item) => item.path === normalized);
}

/** Case detail routes are protected by the same Role set as the Case list. */
export function getCaseDetailIdFromPath(pathname: string): string | null {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const match = normalized.match(/^\/cases\/([1-9]\d*)$/);
  return match ? match[1] : null;
}

function getCaseFileDetailIdFromPath(pathname: string): string | null {
  return pathname.match(/^\/case-files\/(\d+)$/)?.[1] ?? null;
}

export function getRouteLabelForPath(pathname: string): string | undefined {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const caseFileId = getCaseFileDetailIdFromPath(normalized);
  if (caseFileId) {
    return t('အမှုဖိုင် အသေးစိတ်');
  }
  const caseId = getCaseDetailIdFromPath(normalized);
  if (caseId) {
    const caseNumber = getCaseDetailLabel(Number(caseId));
    return caseNumber
      ? t('အမှု {p0}', { p0: caseNumber })
      : t('အမှု အသေးစိတ်');
  }
  return (
    getOrganizationWorkspaceByPath(normalized)?.label ??
    getNavItemByPath(normalized)?.label
  );
}

export function getNavItemByPath(pathname: string): NavItem | undefined {
  if (getCaseFileDetailIdFromPath(pathname)) {
    return NAV_ITEMS.find((item) => item.id === 'case-files');
  }
  if (getCaseDetailIdFromPath(pathname)) {
    return NAV_ITEMS.find((item) => item.id === 'cases');
  }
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
  const organization = getNavItem('organization');

  if (normalized === organization.path) {
    return [root, { label: organization.label }];
  }

  const workspace = getOrganizationWorkspaceByPath(normalized);
  if (workspace) {
    return [
      root,
      { label: organization.label, to: organization.path },
      { label: workspace.label },
    ];
  }

  const caseFileId = getCaseFileDetailIdFromPath(normalized);
  if (caseFileId) {
    const caseFiles = getNavItem('case-files');
    return [
      root,
      { label: NAV_GROUPS.find((group) => group.id === 'operations')?.label ?? t('လုပ်ငန်းဆောင်ရွက်မှု') },
      { label: caseFiles.label, to: caseFiles.path },
      { label: t('အမှုဖိုင် အသေးစိတ်') },
    ];
  }

  const caseId = getCaseDetailIdFromPath(normalized);
  if (caseId) {
    const cases = getNavItem('cases');
    const caseNumber = getCaseDetailLabel(Number(caseId));
    return [
      root,
      { label: cases.label, to: cases.path },
      { label: caseNumber ?? t('အမှု အသေးစိတ်') },
    ];
  }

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
