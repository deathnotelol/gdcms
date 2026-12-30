import { Link } from 'react-router-dom';

import { t } from '../../lib/i18n';

const STEP_DEFINITIONS = [
  { labelKey: 'အမှု', to: '/cases' },
  { labelKey: 'အမှုဖိုင်', to: '/case-files' },
  { labelKey: 'စာရွက်စာတမ်း', to: '/documents' },
] as const;

export interface RecordContextCrumb {
  label: string;
  to?: string;
}

export function RecordContextTrail({ items }: { items: readonly RecordContextCrumb[] }) {
  return (
    <nav className="record-context-trail" aria-label={t('မှတ်တမ်း လမ်းကြောင်း')}>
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

/** A compact Case → Case File → Document path. Authorization remains server-enforced. */
export function WorkflowTrail({
  active,
  note,
  caseId,
  caseFileId,
}: {
  active: 0 | 1 | 2;
  note?: string;
  caseId?: number;
  caseFileId?: number;
}) {
  const steps = STEP_DEFINITIONS.map((step, index) => {
    if (index === 1 && caseId) {
      return { ...step, to: `/cases/${caseId}?tab=files`, state: undefined };
    }

    if (index === 2 && caseFileId) {
      return { ...step, to: `/case-files/${caseFileId}?tab=documents`, state: undefined };
    }

    if (index === 2 && caseId) {
      return {
        ...step,
        to: '/documents',
        state: {
          documentListFilters: {
            case_id: String(caseId),
            case_file_id: '',
          },
        },
      };
    }

    return { ...step, state: undefined };
  });

  return (
    <section className="workflow-trail" aria-label={t('လုပ်ငန်းစဉ် လမ်းကြောင်း')}>
      <ol className="workflow-trail-steps">
        {steps.map((step, index) => (
          <li
            key={step.labelKey}
            className={`workflow-trail-step${index === active ? ' workflow-trail-step-active' : ''}${index < active ? ' workflow-trail-step-done' : ''}`}
            aria-current={index === active ? 'step' : undefined}
          >
            <Link to={step.to} state={step.state}>{t(step.labelKey)}</Link>
          </li>
        ))}
      </ol>
      {note ? <p className="workflow-trail-note">{note}</p> : null}
    </section>
  );
}
