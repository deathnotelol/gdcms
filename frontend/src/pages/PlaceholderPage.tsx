import { t } from '../lib/i18n';
import { useState } from 'react';

import {
  Alert,
  Badge,
  EmptyState,
  Icon,
  PageHeader,
  Pagination,
  Skeleton,
} from '../components/ui';
import { createPagination } from '../lib/api';
import {
  buildDateRangeQuery,
  formatUtcDateTime,
  validateDateRange,
} from '../lib/date';
import { COPY } from '../lib/i18n';
import {
  getNavItem,
  type NavItemId,
} from '../lib/navigation';

export function PlaceholderPage({ navId }: { navId: NavItemId }) {
  const item = getNavItem(navId);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const range = validateDateRange({ fromDate, toDate });
  const query = buildDateRangeQuery({ fromDate, toDate });

  return (
    <>
      <PageHeader
        eyebrow={
          item.step
            ? t("စီမံထားသော မော်ဂျူး · အဆင့် {p0}", { p0: item.step })
            : t("စီမံထားသော မော်ဂျူး")
        }
        title={item.label}
        description={item.description}
        actions={<Badge variant="warning">{t("အစမ်းကြည့်ရှုရန်သာ")}</Badge>}
      />

      <Alert
        variant="info"
        title={t("အခြေခံစနစ် ပြင်ဆင်ပြီး၊ အချက်အလက် မျက်နှာပြင် စောင့်ဆိုင်းနေသည်")}
      >
        {t("ဤနေရာသည် မော်ဂျူး၏ လမ်းကြောင်းနှင့် အခန်းကဏ္ဍအလိုက် မြင်ရမှုကို သီးသန့်ထားပါသည်။ ဆာဗာ လမ်းကြောင်းများ၊ စာချုပ်များနှင့် နယ်နိမိတ် စည်းမျဉ်းများ မပြောင်းလဲပါ။ နောက်တစ်ဆင့် UI ပေါင်းစပ်မှုတွင် ဤမျက်နှာပြင်ကို ချိတ်ဆက်ပါမည်။")}</Alert>

      <div className="dashboard-grid" style={{ marginTop: '1.15rem' }}>
        <section className="card" aria-labelledby="capabilities-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="capabilities-title">
                {t("စီမံထားသော လုပ်ဆောင်ချက်များ")}</h2>
              <p className="card-subtitle">
                {t("ပေါင်းစပ်သည့်အခါ ဤမျက်နှာပြင် ပေးမည့် လုပ်ဆောင်ချက်များ။")}</p>
            </div>
            <Icon name="check" />
          </div>
          <div className="card-body">
            <ul className="brand-points" style={{ color: 'var(--ink-soft)' }}>
              {item.capabilities.map((capability) => (
                <li key={capability}>{capability}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="card" aria-labelledby="access-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="access-title">
                {t("ဝင်ရောက်ခွင့်နှင့် နယ်နိမိတ် မှတ်ချက်များ")}</h2>
              <p className="card-subtitle">
                {t("ဆာဗာမှ ကာကွယ်ရေးနှင့် ဝန်ဆောင်မှုများက အတည်ပြုပါသည်။")}</p>
            </div>
            <Icon name="shield" />
          </div>
          <div className="card-body">
            <Alert variant="warning">{item.accessNote}</Alert>
          </div>
        </section>
      </div>

      <div className="dashboard-grid" style={{ marginTop: '1.15rem' }}>
        <section className="card" aria-labelledby="filters-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="filters-title">
                {t("ရက်စွဲ စစ်ထုတ်မှု စည်းမျဉ်း")}</h2>
              <p className="card-subtitle">
                {t("တင်းကြပ်သော YYYY-MM-DD တန်ဖိုးများနှင့် fromDate ≤ toDate။")}</p>
            </div>
          </div>
          <div className="card-body">
            <div className="module-grid">
              <div className="field">
                <label htmlFor={`${navId}-from-date`}>{COPY.fromDate}</label>
                <input
                  id={`${navId}-from-date`}
                  type="date"
                  value={fromDate}
                  onChange={(event) => setFromDate(event.target.value)}
                  aria-invalid={Boolean(range.error && fromDate)}
                />
              </div>
              <div className="field">
                <label htmlFor={`${navId}-to-date`}>{COPY.toDate}</label>
                <input
                  id={`${navId}-to-date`}
                  type="date"
                  value={toDate}
                  onChange={(event) => setToDate(event.target.value)}
                  aria-invalid={Boolean(range.error && toDate)}
                />
              </div>
            </div>

            {range.error ? (
              <div style={{ marginTop: '1rem' }}>
                <Alert variant="error">{range.error}</Alert>
              </div>
            ) : null}

            <p className="field-hint" style={{ marginTop: '1rem' }}>
              {t("မေးခွန်း —")}{JSON.stringify(query)} {t("· ပြသချိန် ဇုန် — Asia/Yangon (")}{formatUtcDateTime(new Date())})
            </p>
          </div>
        </section>

        <section className="card" aria-labelledby="uikit-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="uikit-title">
                {t("ပြန်သုံးနိုင်သော UI ကိရိယာ")}</h2>
              <p className="card-subtitle">
                {t("တင်ခြင်း၊ ဗလာနှင့် စာမျက်နှာခွဲ ပုံစံများ အသုံးပြုနိုင်ပါပြီ။")}</p>
            </div>
          </div>
          <div className="card-body">
            <Skeleton lines={3} />
            <div style={{ marginTop: '1rem' }}>
              <EmptyState
                title={COPY.noRecords}
                description={t("ပေါင်းစပ်ထားသော မော်ဂျူးများတွင် ဆာဗာ စာမျက်နှာခွဲဖြင့် ဇယားများ ဤနေရာတွင် ပြသပါမည်။")}
              />
            </div>
          </div>
          <Pagination
            pagination={createPagination()}
            onPageChange={() => undefined}
            disabled
          />
        </section>
      </div>
    </>
  );
}
