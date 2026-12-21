import { Link } from 'react-router-dom';

import { t } from '../../lib/i18n';

const STEP_DEFINITIONS = [
  { labelKey: 'အဆင့် ၁ — အမှုကို ရှာပါ', to: '/cases' },
  { labelKey: 'အဆင့် ၂ — အမှုဖိုင်ကို ဖွင့်ပါ', to: '/case-files' },
  { labelKey: 'အဆင့် ၃ — စာရွက်စာတမ်းကို ရှာပါ', to: '/archive' },
] as const;

export interface RecordContextCrumb {
  label: string;
  to?: string;
}

/** Record-level breadcrumb for Case / Case File / Document detail views. */
export function RecordContextTrail({
  items,
}: {
  items: readonly RecordContextCrumb[];
}) {
  return (
    <nav
      className="record-context-trail"
      aria-label={t('မှတ်တမ်း လမ်းကြောင်း')}
    >
      <ol>
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`}>
            {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Visual Case → Case File → Document path; server still enforces access. */
export function WorkflowTrail({
  active,
  note,
}: {
  active: 0 | 1 | 2;
  note?: string;
}) {
  return (
    <section className="workflow-trail" aria-label={t('လုပ်ငန်းစဉ် လမ်းကြောင်း')}>
      <ol className="workflow-trail-steps">
        {STEP_DEFINITIONS.map((step, index) => (
          <li
            key={step.labelKey}
            className={`workflow-trail-step${index === active ? ' workflow-trail-step-active' : ''}${index < active ? ' workflow-trail-step-done' : ''}`}
            aria-current={index === active ? 'step' : undefined}
          >
            <Link to={step.to}>{t(step.labelKey)}</Link>
          </li>
        ))}
      </ol>
      {note ? <p className="workflow-trail-note">{note}</p> : null}
    </section>
  );
}
