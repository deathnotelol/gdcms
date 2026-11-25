import { Link } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { formatUtcDateTime } from '../lib/date';
import { COPY, ROLE_CONTEXT, t } from '../lib/i18n';
import {
  formatRoleLabel,
  getNavigationForRole,
} from '../lib/navigation';
import {
  Alert,
  Badge,
  Icon,
  PageHeader,
  type BadgeVariant,
} from '../components/ui';

function roleBadgeVariant(roleCode: string): BadgeVariant {
  if (roleCode === 'system_administrator') {
    return 'warning';
  }
  if (roleCode === 'executive_officer' || roleCode === 'assistant_secretary') {
    return 'brand';
  }
  if (roleCode === 'officer') {
    return 'info';
  }
  return 'success';
}

export function DashboardPage() {
  const { session } = useAuth();

  if (!session) {
    return null;
  }

  const { user } = session;
  const roleCode = user.roleCode;
  const roleContext = ROLE_CONTEXT[roleCode];
  const moduleItems = getNavigationForRole(roleCode).filter(
    (item) => item.id !== 'dashboard',
  );

  return (
    <>
      <PageHeader
        eyebrow={t('မူလစာမျက်နှာ')}
        title={t('မင်္ဂလာပါ၊ {p0}', { p0: user.fullName })}
        description={t('ရုံးလုပ်ငန်းဆိုင်ရာစီမံခန့်ခွဲမှုစနစ်အတွက် အသုံးပြုနိုင်သည့် အခန်းကဏ္ဍများ။')}
        actions={
          <Badge variant={roleBadgeVariant(roleCode)}>
            {formatRoleLabel(roleCode)}
          </Badge>
        }
      />

      {roleContext ? (
        <Alert
          variant={
            roleCode === 'system_administrator' ||
            roleCode === 'executive_officer'
              ? 'warning'
              : 'info'
          }
          title={roleContext.title}
        >
          {roleContext.note}
        </Alert>
      ) : null}

      <section className="card quick-access" aria-labelledby="quick-access-title">
        <div className="card-header">
          <div>
            <h2 className="card-title" id="quick-access-title">
              {COPY.quickAccess}
            </h2>
            <p className="card-subtitle">
              {t('သင့်အခန်းကဏ္ဍအတွက် ရနိုင်သော လုပ်ငန်းခွင်များ။ ဝင်ရောက်ခွင့် ဆုံးဖြတ်ချက်အားလုံးကို ဆာဗာမှ ပြုလုပ်ပါသည်။')}
            </p>
          </div>
        </div>
        <ul className="quick-access-list">
          {moduleItems.map((item) => (
            <li key={item.id}>
              <Link to={item.path} className="quick-access-item">
                <span className="quick-access-icon" aria-hidden="true">
                  <Icon name={item.icon} />
                </span>
                <span className="quick-access-text">
                  <strong>{item.label}</strong>
                  <span>{item.description}</span>
                </span>
                <Icon name="chevron" size={16} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="account-strip" aria-label={COPY.accountSession}>
        <span>
          <strong>{COPY.signedInAs}</strong> {user.fullName} (@{user.username})
        </span>
        <span>
          <strong>{t('အခန်းကဏ္ဍ')}</strong> {formatRoleLabel(roleCode)}
        </span>
        <span>
          <strong>{COPY.sessionExpires}</strong>{' '}
          {formatUtcDateTime(session.expiresAt)}
        </span>
      </section>
    </>
  );
}
