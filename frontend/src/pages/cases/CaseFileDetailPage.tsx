import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState, PageHeader } from '../../components/ui';
import { CaseFileDetailDialog } from '../../components/cases/CaseFileDetailDialog';
import { useAuth } from '../../context/AuthContext';
import { COPY, t } from '../../lib/i18n';

export function CaseFileDetailPage() {
  const { fileId: fileIdParam } = useParams<{ fileId: string }>();
  const navigate = useNavigate();
  const { session } = useAuth();
  const fileId = Number(fileIdParam);
  const validFileId = Number.isSafeInteger(fileId) && fileId > 0;

  if (!validFileId) {
    return (
      <div className="org-workspace org-workspace-exec case-workspace">
        <PageHeader
          eyebrow={t('အမှုဖိုင် စီမံခန့်ခွဲမှု')}
          title={t('အမှုဖိုင် အသေးစိတ်')}
          variant="workspace"
        />
        <EmptyState
          variant="workspace"
          title={t('အမှုဖိုင် မတွေ့ပါ')}
          description={COPY.noRecordsDescription}
        />
      </div>
    );
  }

  return (
    <CaseFileDetailDialog
      fileId={fileId}
      roleCode={session?.user.roleCode}
      userId={session?.user.id}
      pageMode
      onClose={() => navigate('/case-files')}
      onChanged={() => undefined}
    />
  );
}
