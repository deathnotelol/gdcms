import { t } from '../lib/i18n';
import { Link, useLocation } from 'react-router-dom';

import { Alert, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getLandingPathForRole } from '../lib/navigation';

interface LocationState {
  from?: string;
}

export function AccessDeniedPage() {
  const location = useLocation();
  const { session } = useAuth();
  const attemptedPath = (location.state as LocationState | null)?.from;

  return (
    <>
      <PageHeader
        eyebrow={t("ဝင်ရောက်ခွင့် ကန့်သတ်ထားသည်")}
        title={t("ဤမော်ဂျူးကို ဖွင့်၍ မရပါ")}
        description={t("သင့်အကောင့်တွင် ဤနေရာအတွက် လိုအပ်သော အခန်းကဏ္ဍ မရှိပါ။ နောက်ဆုံး အတည်ပြုချက်ကို ဆာဗာမှ ပြုလုပ်ပါသည်။")}
      />
      <Alert variant="warning" title={t("လိုအပ်ပါက ဝင်ရောက်ခွင့် တောင်းပါ")}>
        {attemptedPath
          ? t("တောင်းဆိုထားသော လမ်းကြောင်း — {p0}။", { p0: attemptedPath })
          : null}
        {t("ဤအချက်အလက် မှားယွင်းသည်ဟု ထင်ပါက စနစ်စီမံအုပ်ချုပ်သူထံ ဆက်သွယ်ပါ။")}</Alert>
      <div className="page-header-actions" style={{ marginTop: '1.25rem' }}>
        <Link
          className="button button-primary"
          to={getLandingPathForRole(session?.user.roleCode)}
        >
          {t("ခွင့်ပြုထားသော စာမျက်နှာသို့ ပြန်သွားရန်")}</Link>
      </div>
    </>
  );
}
