import { t } from '../../lib/i18n';
import type { ReactNode } from 'react';

import { Alert, Field, Icon } from '../ui';
import { COPY } from '../../lib/i18n';
import { userLabel } from '../../lib/organization';
import { formatRoleLabel } from '../../lib/navigation';
import type {
  Department,
  DirectoryUser,
  Section,
} from '../../types/organization';

export function PageSection({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card org-section">
      <div className="card-header">
        <div>
          <h2 className="card-title">{title}</h2>
          {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
        </div>
        {actions ? <div className="record-actions">{actions}</div> : null}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}

export function ScopeNote({ children }: { children: ReactNode }) {
  return (
    <div className="scope-note">
      <Icon name="shield" size={16} />
      <span>{children}</span>
    </div>
  );
}

export function UserPicker({
  id,
  value,
  onChange,
  users,
  sections = [],
  required = false,
  disabled = false,
  hint,
  label = t("ဆိုင်ရာ အသုံးပြုသူ"),
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  users: DirectoryUser[];
  sections?: Section[];
  required?: boolean;
  disabled?: boolean;
  hint?: string;
  label?: string;
}) {
  const known = users.some((user) => String(user.id) === value);

  return (
    <Field
      label={label}
      htmlFor={id}
      required={required}
      hint={hint ?? (users.length === 0 ? t("ရရှိနိုင်သော အသုံးပြုသူ မရှိပါ") : undefined)}
    >
      <select
        id={id}
        value={known ? value : ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || users.length === 0}
      >
        <option value="">
          {users.length === 0
            ? t("ရွေးချယ်စရာ မရှိပါ")
            : t("အသုံးပြုသူ ရွေးပါ")}
        </option>
        {!known && value ? (
          <option value="" disabled>
            {t("ရွေးထားသော အချက်အလက် မရနိုင်ပါ")}
          </option>
        ) : null}
        {users.map((user) => {
          const section = user.sectionId
            ? sections.find((item) => item.id === user.sectionId)
            : null;
          const details = [
            user.roleCode ? formatRoleLabel(user.roleCode) : null,
            section ? `${section.code} — ${section.name}` : null,
          ]
            .filter(Boolean)
            .join(' · ');

          return (
            <option value={String(user.id)} key={user.id}>
              {userLabel({
                id: user.id,
                username: user.username,
                fullName: user.fullName,
                email: null,
                departmentId: user.departmentId ?? null,
                roleCode: user.roleCode ?? null,
              })}
              {details ? ` — ${details}` : ''}
              {user.isActive ? '' : t(" (အသက်မဝင်)")}
            </option>
          );
        })}
      </select>
    </Field>
  );
}

export function DepartmentPicker({
  id,
  value,
  onChange,
  departments,
  required = false,
  disabled = false,
  label = t("ဌာန"),
  hint,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  departments: Department[];
  required?: boolean;
  disabled?: boolean;
  label?: string;
  hint?: string;
}) {
  const known = departments.some((department) => String(department.id) === value);

  return (
    <Field label={label} htmlFor={id} required={required} hint={hint}>
      <select
        id={id}
        value={known ? value : ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || departments.length === 0}
      >
        <option value="">
          {departments.length === 0
            ? t("ရွေးချယ်စရာ မရှိပါ")
            : t("ဌာန ရွေးပါ")}
        </option>
        {!known && value ? (
          <option value="" disabled>
            {t("ရွေးထားသော အချက်အလက် မရနိုင်ပါ")}
          </option>
        ) : null}
        {departments.map((department) => (
          <option value={String(department.id)} key={department.id}>
            {department.code} — {department.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function SectionPicker({
  id,
  value,
  onChange,
  sections,
  required = false,
  disabled = false,
  label = t("ဌာနခွဲ"),
  hint,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  sections: Section[];
  required?: boolean;
  disabled?: boolean;
  label?: string;
  hint?: string;
}) {
  const known = sections.some((section) => String(section.id) === value);

  return (
    <Field label={label} htmlFor={id} required={required} hint={hint}>
      <select
        id={id}
        value={known ? value : ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || sections.length === 0}
      >
        <option value="">
          {sections.length === 0
            ? t("ရွေးချယ်စရာ မရှိပါ")
            : t("ဌာနခွဲ ရွေးပါ")}
        </option>
        {!known && value ? (
          <option value="" disabled>
            {t("ရွေးထားသော အချက်အလက် မရနိုင်ပါ")}
          </option>
        ) : null}
        {sections.map((section) => (
          <option value={String(section.id)} key={section.id}>
            {section.code} — {section.name}
            {section.is_active ? '' : t(" (အသက်မဝင်)")}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function ReasonField({
  id,
  value,
  onChange,
  required = true,
  label = COPY.reason,
  hint = t("စာရင်းစစ် မှတ်တမ်းတွင် မှတ်သားပြီး တာဝန်ခွဲဝေမှု မှတ်တမ်းတွင် ပြသပါမည်။"),
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  label?: string;
  hint?: string;
}) {
  return (
    <Field label={label} htmlFor={id} required={required} hint={hint}>
      <textarea
        id={id}
        value={value}
        maxLength={500}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("ဤပြောင်းလဲမှု ပြုလုပ်ရသည့် အကြောင်းရင်း ရေးပါ")}
      />
    </Field>
  );
}

export function NotesField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field
      label={COPY.notes}
      htmlFor={id}
      hint={t("ရွေးချယ်စရာ အပိုအချက်အလက် (စာလုံး 2000 အထိ)။")}
    >
      <textarea
        id={id}
        value={value}
        maxLength={2000}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("ပြန်လည်သုံးသပ်သူအတွက် အပိုအချက်အလက် (ရွေးချယ်စရာ)")}
      />
    </Field>
  );
}

export function DetailGrid({ rows }: { rows: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="detail-grid">
      {rows.map((row) => (
        <div className="detail-row" key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReadOnlyNotice() {
  return (
    <Alert variant="info" title={COPY.readOnlyView}>
      {COPY.safeProjectionNote}
    </Alert>
  );
}
