import { t } from '../lib/i18n';
import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../lib/api';
import { readSession } from '../lib/authStorage';
import { COPY } from '../lib/i18n';
import { getLandingPathForRole } from '../lib/navigation';
import { Alert } from './ui';

interface LocationState {
  from?: string;
}

export function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);

    const trimmedIdentifier = identifier.trim();

    if (!trimmedIdentifier) {
      setError(t("အသုံးပြုသူအမည် ထည့်ပါ။"));
      return;
    }

    // The backend looks users up by username only; fail early with a clear hint.
    if (trimmedIdentifier.includes('@')) {
      setError(
        t("ဤစနစ်တွင် အီးမေးလ်ဖြင့် ဝင်ရောက်မှု မရှိသေးပါ။ အသုံးပြုသူအမည်ကိုသာ ထည့်ပါ။"),
      );
      return;
    }

    if (trimmedIdentifier.length > 100) {
      setError(t("အသုံးပြုသူအမည်သည် စာလုံး ၁၀၀ အောက်သာ ဖြစ်ရပါမည်။"));
      return;
    }

    if (!password) {
      setError(t("စကားဝှက် ထည့်ပါ။"));
      return;
    }

    if (password.length > 255) {
      setError(t("စကားဝှက်သည် စာလုံး ၂၅၅ အောက်သာ ဖြစ်ရပါမည်။"));
      return;
    }

    setIsSubmitting(true);

    try {
      await login(trimmedIdentifier, password);
      const requestedFrom = (location.state as LocationState | null)?.from;
      navigate(
        requestedFrom && requestedFrom.startsWith('/') && requestedFrom !== '/login'
          ? requestedFrom
          : getLandingPathForRole(readSession()?.user.roleCode),
        { replace: true },
      );
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      {error ? (
        <Alert variant="error" title={t("အကောင့်ဝင်ရန် မအောင်မြင်ပါ")}>
          {error}
        </Alert>
      ) : null}

      <div className="field">
        <label htmlFor="identifier">{t("အသုံးပြုသူအမည်")}</label>
        <input
          id="identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          placeholder={t("အသုံးပြုသူအမည် ထည့်ပါ")}
          value={identifier}
          disabled={isSubmitting}
          onChange={(event) => setIdentifier(event.target.value)}
          aria-invalid={Boolean(error && !identifier.trim())}
        />
        <p className="field-hint">
          {t("သင့်အဖွဲ့အစည်းဆိုင်ရာ အသုံးပြုသူအမည်ဖြစ်ပါသည်။ အီးမေးလ်ဖြင့် ဝင်ရောက်မှု မရနိုင်သေးပါ။")}</p>
      </div>

      <div className="field">
        <label htmlFor="password">{t("စကားဝှက်")}</label>
        <div className="password-input">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder={t("စကားဝှက် ထည့်ပါ")}
            value={password}
            disabled={isSubmitting}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(error && !password)}
          />
          <button
            type="button"
            className="toggle-password"
            onClick={() => setShowPassword((visible) => !visible)}
            disabled={isSubmitting}
            aria-label={showPassword ? t("စကားဝှက် ဖျောက်ရန်") : t("စကားဝှက် ပြရန်")}
          >
            {showPassword ? t("ဖျောက်ရန်") : t("ပြရန်")}
          </button>
        </div>
      </div>

      <button
        type="submit"
        className="button button-primary submit-button"
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <span className="spinner" aria-hidden="true" />
            {COPY.signingIn}
          </>
        ) : (
          COPY.signIn
        )}
      </button>
    </form>
  );
}
