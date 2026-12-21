import { t } from '../../lib/i18n';
import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';

import {
  Badge,
  EmptyState,
  PageHeader,
  type BadgeVariant,
} from '../../components/ui';
import { CaseDetailWorkspace } from '../../components/cases/CaseDetailWorkspace';
import { ScopeNote } from '../../components/organization/OrganizationBits';
import { WorkflowTrail } from '../../components/workflow/WorkflowTrail';
import { useAuth } from '../../context/AuthContext';
import { setCaseDetailLabel } from '../../lib/caseDetailTitle';
import { COPY } from '../../lib/i18n';
import {
  canManageCases,
} from '../../lib/case-management';
import { formatRoleLabel } from '../../lib/navigation';
import type { CaseRecord } from '../../types/case-management';

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') {
    return 'warning';
  }
  if (roleCode === 'executive_officer') {
    return 'accent';
  }
  return canManageCases(roleCode) ? 'brand' : 'info';
}

export function CaseDetailPage() {
  const { caseId: caseIdParam } = useParams<{ caseId: string }>();
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;
  const userId = session?.user.id;
  const caseId = Number(caseIdParam);
  const validCaseId = Number.isSafeInteger(caseId) && caseId > 0;

  const [record, setRecord] = useState<CaseRecord | null>(null);

  const handleRecordChange = useCallback((next: CaseRecord | null) => {
    setRecord(next);
    if (next) {
      setCaseDetailLabel(next.id, next.case_number);
    }
  }, []);

  if (!validCaseId) {
    return (
      <div className="org-workspace org-workspace-exec case-workspace">
        <PageHeader
          eyebrow={t('အမှု စီမံခန့်ခွဲမှု')}
          title={t('အမှု အသေးစိတ်')}
          variant="workspace"
        />
        <EmptyState
          variant="workspace"
          title={t('အမှု မတွေ့ပါ')}
          description={COPY.noRecordsDescription}
        />
      </div>
    );
  }

  return (
    <div className="org-workspace org-workspace-exec case-workspace case-detail-page">
      <PageHeader
        eyebrow={t('အမှု စီမံခန့်ခွဲမှု')}
        title={
          record
            ? `${record.case_number} — ${record.title}`
            : t('အမှု အသေးစိတ်')
        }
        variant="workspace"
        actions={
          <Badge variant={roleBadgeVariant(roleCode)}>
            {formatRoleLabel(roleCode)}
          </Badge>
        }
      />

      <WorkflowTrail
        active={0}
        note={
          canManageCases(roleCode)
            ? t('အမှုကို ရွေးပြီးနောက် အမှုဖိုင်များကို ဤနေရာတွင် ဖွင့်နိုင်ပါသည်။')
            : t('မိမိတာဝန်ခံထားသော အမှုများသာ ပြသပါသည်။')
        }
      />

      <ScopeNote variant="workspace">
        {t('ဝင်ရောက်ခွင့်နှင့် လုပ်ငန်းစဉ် စည်းမျဉ်းများကို ဆာဗာမှ အတည်ပြုပါသည်။')}
      </ScopeNote>

      <CaseDetailWorkspace
        caseId={caseId}
        roleCode={roleCode}
        userId={userId}
        variant="page"
        onRecordChange={handleRecordChange}
      />
    </div>
  );
}
