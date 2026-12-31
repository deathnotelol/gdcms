import { useEffect, useState, type FormEvent } from 'react';

import { useAction } from '../../hooks/useAction';
import { t } from '../../lib/i18n';
import { caseSectionLabel } from '../../lib/case-management';
import { caseFilesApi } from '../../services/caseManagementApi';
import type { CaseFileRecord, CaseFileTransferTarget } from '../../types/case-management';
import { Field, Modal } from '../ui';

export function CaseFileTransferDialog({
  open,
  record,
  onClose,
  onTransferred,
}: {
  open: boolean;
  record: CaseFileRecord | null;
  onClose: () => void;
  onTransferred: () => void;
}) {
  const [targets, setTargets] = useState<CaseFileTransferTarget[]>([]);
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [targetError, setTargetError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (!open || !record) return;
    const controller = new AbortController();
    setLoadingTargets(true);
    setTargetError(null);
    setTargets([]);
    setTargetId('');
    setReason('');
    caseFilesApi.transferTargets(record.id, controller.signal)
      .then((items) => {
        setTargets(items);
        setTargetId(items[0] ? String(items[0].id) : '');
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setTargetError(caught instanceof Error ? caught.message : t('ဌာနခွဲစာရင်း ရယူ၍ မရပါ။'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTargets(false);
      });
    return () => controller.abort();
  }, [open, record]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record || !targetId || reason.trim().length < 3) return;
    const result = await run(
      () => caseFilesApi.transfer(record.id, {
        to_section_id: Number(targetId),
        reason: reason.trim(),
      }),
      { title: t('အမှုဖိုင် တာဝန်ခံဌာနခွဲ ပြောင်းလဲပြီး') },
    );
    if (result) {
      onTransferred();
      onClose();
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      title={t('အမှုဖိုင် တာဝန်ခံဌာနခွဲ ပြောင်းရန်')}
      footer={
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>
            {t('ပယ်ဖျက်ရန်')}
          </button>
          <button type="submit" form="case-file-transfer-form" className="button button-primary" disabled={busy || loadingTargets || !targetId || reason.trim().length < 3}>
            {busy ? t('လုပ်ဆောင်နေသည်…') : t('အတည်ပြု ပြောင်းရွှေ့ရန်')}
          </button>
        </div>
      }
    >
      <form id="case-file-transfer-form" className="form-grid" onSubmit={submit}>
        <p>{t('ဤအမှုဖိုင်နှင့် ၎င်းအောက်ရှိ Document အားလုံး၏ တာဝန်ခံဌာနခွဲကို တစ်ပြိုင်နက် ပြောင်းလဲမည်ဖြစ်ပြီး မှတ်တမ်းကို မဖျက်နိုင်အောင် သိမ်းဆည်းပါမည်။')}</p>
        {record?.responsible_section ? (
          <p>
            <strong>{t('လက်ရှိတာဝန်ခံဌာနခွဲ')}:</strong>{' '}
            {caseSectionLabel(record.responsible_section)}
          </p>
        ) : (
          <p className="alert alert-warning" role="status">
            {t('လက်ရှိတာဝန်ခံဌာနခွဲ မသတ်မှတ်ရသေးပါ။ ဤအမှုဖိုင်ကို Transfer မလုပ်နိုင်ပါ။')}
          </p>
        )}
        {targetError ? <p className="form-error" role="alert">{targetError}</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <Field label={t('တာဝန်ခံဌာနခွဲအသစ်')} htmlFor="case-file-transfer-target" required>
          <select
            id="case-file-transfer-target"
            value={targetId}
            onChange={(event) => setTargetId(event.target.value)}
            disabled={loadingTargets || targets.length === 0}
          >
            {targets.map((target) => (
              <option key={target.id} value={target.id}>{caseSectionLabel(target)}</option>
            ))}
          </select>
        </Field>
        {!loadingTargets && targets.length === 0 && !targetError ? (
          <p>{t('ပြောင်းရွှေ့နိုင်သော အသက်ဝင်ဌာနခွဲ မရှိပါ။')}</p>
        ) : null}
        <Field label={t('ပြောင်းရွှေ့ရသည့် အကြောင်းပြချက်')} htmlFor="case-file-transfer-reason" required>
          <textarea
            id="case-file-transfer-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={3}
            maxLength={500}
            rows={3}
          />
        </Field>
      </form>
    </Modal>
  );
}
