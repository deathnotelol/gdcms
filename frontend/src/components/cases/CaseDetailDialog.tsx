import { useCallback, useState } from 'react';

import { COPY, t } from '../../lib/i18n';
import { Modal } from '../ui';
import { CaseDetailWorkspace } from './CaseDetailWorkspace';
import type { CaseRecord } from '../../types/case-management';

/**
 * Drawer entry point retained for flows that still open Case details in place.
 * All loading, rendering, and mutation logic lives in CaseDetailWorkspace so
 * the drawer and the route page cannot drift apart.
 */
export function CaseDetailDialog({
  caseId,
  roleCode,
  userId,
  version = 0,
  reloadSignal = 0,
  onClose,
  onChanged,
}: {
  caseId: number;
  roleCode: string | null | undefined;
  userId: number | undefined;
  version?: number;
  reloadSignal?: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(t('အမှု အသေးစိတ်'));

  const handleRecordChange = useCallback((record: CaseRecord | null) => {
    setTitle(
      record ? `${record.case_number} — ${record.title}` : t('အမှု အသေးစိတ်'),
    );
  }, []);

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      wide
      footer={
        <button type="button" className="button button-secondary" onClick={onClose}>
          {COPY.close}
        </button>
      }
    >
      <CaseDetailWorkspace
        caseId={caseId}
        roleCode={roleCode}
        userId={userId}
        version={version}
        reloadSignal={reloadSignal}
        variant="dialog"
        onChanged={onChanged}
        onRecordChange={handleRecordChange}
      />
    </Modal>
  );
}
