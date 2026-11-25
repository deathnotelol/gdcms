import { t } from '../lib/i18n';
import { LoginForm } from '../components/LoginForm';
import { COPY } from '../lib/i18n';

export function LoginPage() {
  return (
    <main className="auth-layout">
      <section className="auth-brand" aria-label={t("GDCMS အကြောင်း")}>
        <div className="brand-mark">GDCMS</div>
        <h1>{COPY.productFullName}</h1>
        <p>
          {t("ဌာနနှင့် ရုံးများတစ်လျှောက် တရားဝင်စာရွက်စာတမ်းများနှင့် အမှုကိစ္စများကို မှတ်ပုံတင်၊ လမ်းကြောင်းခွဲခြားပြီး ခြေရာခံနိုင်သော လုံခြုံသည့် လုပ်ငန်းခွင်တစ်ခု။")}</p>
        <ul className="brand-points">
          <li>{t("ဌာနနှင့် ဌာနခွဲအလိုက် ဝင်ရောက်ခွင့် ကန့်သတ်မှု")}</li>
          <li>{t("စာရင်းစစ်နိုင်သော တာဝန်ခွဲဝေမှု မှတ်တမ်း")}</li>
          <li>{t("ဗဟိုချုပ်ကိုင်ထားသော စာရွက်စာတမ်း ထိန်းချုပ်မှု")}</li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2>{COPY.welcomeBack}</h2>
          <p className="auth-subtitle">{COPY.signInSubtitle}</p>
          <LoginForm />
        </div>
        <p className="auth-footer">{COPY.authFooter}</p>
      </section>
    </main>
  );
}
