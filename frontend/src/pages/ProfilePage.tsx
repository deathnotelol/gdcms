import { useState, type FormEvent } from 'react';

import { DetailGrid } from '../components/organization/OrganizationBits';
import { Alert, Field, Icon, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useAction } from '../hooks/useAction';
import { COPY, t } from '../lib/i18n';
import { usersApi } from '../services/usersApi';
import type { UpdateProfileBody } from '../types/users';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ProfilePage() {
  const { session, updateUser } = useAuth();
  const { busy, error, run } = useAction();
  const user = session!.user;

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user.fullName);
  const [position, setPosition] = useState(user.position ?? '');
  const [email, setEmail] = useState(user.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  function startEditing() {
    setFullName(user.fullName);
    setPosition(user.position ?? '');
    setEmail(user.email ?? '');
    setPassword('');
    setShowPassword(false);
    setValidationError(null);
    setEditing(true);
  }

  function cancelEditing() {
    setPassword('');
    setShowPassword(false);
    setValidationError(null);
    setEditing(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }

    const name = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    let message: string | null = null;

    if (!name || name.length > 150) {
      message = t('မှန်ကန်သော အမည် ထည့်ပါ။');
    } else if (
      !normalizedEmail ||
      normalizedEmail.length > 150 ||
      !EMAIL_PATTERN.test(normalizedEmail)
    ) {
      message = t('မှန်ကန်သော အီးမေးလ် ထည့်ပါ။');
    } else if (password && (password.length < 8 || password.length > 72)) {
      message = t('စကားဝှက်သည် ၈ မှ ၇၂ ကြား ဖြစ်ရမည်။');
    }

    if (message) {
      setValidationError(message);
      return;
    }

    const body: UpdateProfileBody = {
      fullName: name,
      position: position.trim(),
      email: normalizedEmail,
    };
    if (password) {
      body.password = password;
    }

    const result = await run(() => usersApi.updateProfile(body), {
      title: t('ပရိုဖိုင် အောင်မြင်စွာ အပ်ဒိတ်လုပ်ပါသည်'),
    });

    if (!result) {
      return;
    }

    updateUser({ fullName: result.fullName, email: result.email, position: result.position });
    setPassword('');
    setShowPassword(false);
    setValidationError(null);
    setEditing(false);
  }

  return (
    <>
      <PageHeader
        eyebrow={t('အကောင့်')}
        title={t('ကျွန်ုပ်၏ ပရိုဖိုင်')}
        description={t('ကိုယ်တိုင် အမည်၊ အီးမေးလ်နှင့် စကားဝှက်ကိုသာ ပြောင်းလဲနိုင်ပါသည်။')}
      />

      <section className="card profile-card" aria-busy={busy}>
        <div className="card-header">
          <h2 className="card-title">{t('အကောင့် အချက်အလက်')}</h2>
          {!editing ? (
            <button
              type="button"
              className="button button-secondary"
              onClick={startEditing}
            >
              <Icon name="edit" size={16} />
              {COPY.update}
            </button>
          ) : null}
        </div>

        {editing ? (
          <div className="card-body">
            <form className="form-grid" onSubmit={handleSubmit} noValidate>
              <Field
                label={t('အမည်')}
                htmlFor="profile-full-name"
                required
              >
                <input
                  id="profile-full-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  maxLength={150}
                  value={fullName}
                  disabled={busy}
                  onChange={(event) => setFullName(event.target.value)}
                />
              </Field>

              <Field label={t('ရာထူး')} htmlFor="profile-position">
                <input id="profile-position" name="position" type="text" maxLength={150} value={position} disabled={busy} onChange={(event) => setPosition(event.target.value)} />
              </Field>

              <Field
                label={t('အီးမေးလ်')}
                htmlFor="profile-email"
                required
              >
                <input
                  id="profile-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={150}
                  value={email}
                  disabled={busy}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>

              <Field
                label={t('စကားဝှက် အသစ်')}
                htmlFor="profile-password"
                hint={t('မပြောင်းလိုပါက ဗလာထားပါ။')}
              >
                <div className="password-input">
                  <input
                    id="profile-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    placeholder={t('စကားဝှက် အသစ် (ရွေးချယ်စရာ)')}
                    value={password}
                    disabled={busy}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    className="toggle-password"
                    onClick={() => setShowPassword((visible) => !visible)}
                    disabled={busy}
                    aria-label={
                      showPassword
                        ? t('စကားဝှက် ဖျောက်ရန်')
                        : t('စကားဝှက် ပြရန်')
                    }
                  >
                    {showPassword ? t('ဖျောက်ရန်') : t('ပြရန်')}
                  </button>
                </div>
              </Field>

              {validationError || error ? (
                <Alert variant="error" title={COPY.actionFailedTitle}>
                  {validationError ?? error}
                </Alert>
              ) : null}

              <div className="profile-form-actions">
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={busy || !fullName.trim() || !email.trim()}
                >
                  {busy ? <span className="spinner" aria-hidden="true" /> : null}
                  {COPY.save}
                </button>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={cancelEditing}
                  disabled={busy}
                >
                  {COPY.cancel}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="card-body">
            <DetailGrid
              rows={[
                {
                  label: t('အသုံးပြုသူအမည်'),
                  value: `@${user.username}`,
                },
                { label: t('အမည်'), value: user.fullName },
                { label: t('ရာထူး'), value: user.position || COPY.none },
                { label: t('အီးမေးလ်'), value: user.email ?? COPY.noEmail },
              ]}
            />
            <Alert variant="info" title={t('စကားဝှက်')}>
              {t('လုံခြုံရေးအတွက် လက်ရှိ စကားဝှက်ကို မပြသပါ။ အသစ်ပြောင်းလိုပါက ပြင်ဆင်ရန်ကို သုံးပါ။')}
            </Alert>
          </div>
        )}
      </section>
    </>
  );
}
