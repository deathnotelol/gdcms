import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Field, Modal } from '../ui';
import { getErrorMessage } from '../../lib/api';
import { COPY, t } from '../../lib/i18n';
import { formatUtcDateTime } from '../../lib/date';
import { crossSectionDocumentAccessApi, type CrossSectionAccessRequest } from '../../services/documentsApi';

export function CrossSectionAccessPanel({ documentId, roleCode, classification, onChanged }: {
  documentId: number;
  roleCode: string | null | undefined;
  classification: string;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<CrossSectionAccessRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'request' | 'approve' | 'reject' | 'renew' | 'revoke' | null>(null);
  const [selected, setSelected] = useState<CrossSectionAccessRequest | null>(null);
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState('7');

  const load = useCallback(async () => {
    if ((roleCode !== 'staff' && roleCode !== 'officer') || classification === 'top_secret') return;
    setLoading(true); setError(null);
    try {
      const result = await crossSectionDocumentAccessApi.list();
      setItems(result.filter((item) => item.document_id === documentId));
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [documentId, roleCode, classification]);

  useEffect(() => { void load(); }, [load]);

  function open(next: typeof dialog, item?: CrossSectionAccessRequest) {
    setError(null);
    setSelected(item ?? null); setReason(''); setDuration('7'); setDialog(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) { setError(t('အကြောင်းပြချက် ထည့်သွင်းပါ။')); return; }
    setBusy(true); setError(null);
    try {
      if (dialog === 'request') await crossSectionDocumentAccessApi.request(documentId, reason.trim());
      if (dialog === 'approve' && selected) await crossSectionDocumentAccessApi.approve(selected.id, Number(duration), reason.trim());
      if (dialog === 'reject' && selected) await crossSectionDocumentAccessApi.reject(selected.id, reason.trim());
      if (dialog === 'renew' && selected) await crossSectionDocumentAccessApi.renew(selected.id, reason.trim());
      if (dialog === 'revoke' && selected) await crossSectionDocumentAccessApi.revoke(selected.id, reason.trim());
      setDialog(null); await load(); onChanged();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const isStaff = roleCode === 'staff';
  const isOfficer = roleCode === 'officer';
  if ((!isStaff && !isOfficer) || classification === 'top_secret') return null;

  return (
    <section className="case-detail-pane" style={{ marginTop: '1rem' }}>
      <div className="case-section-title">
        <div>
          <h3>{t('အခြား Section မှ Document ဝင်ရောက်ခွင့်')}</h3>
          <p>{t('Preview နှင့် Download အတွက်သာ သတ်မှတ်ကာလအတွင်း ခွင့်ပြုချက်တောင်းခံနိုင်ပါသည်။')}</p>
        </div>
        {(isStaff || isOfficer) ? (
          <button type="button" className="button button-secondary button-small" onClick={() => open('request')}>
            {t('ဝင်ရောက်ခွင့် တောင်းရန်')}
          </button>
        ) : null}
      </div>
      {error && !dialog ? <Alert variant="error" title={COPY.actionFailedTitle}>{error}</Alert> : null}
      {loading ? <p className="field-hint">{t('မှတ်တမ်းများ ဖတ်ရှုနေသည်…')}</p> : null}
      {!loading && items.length === 0 ? <p className="case-empty">{t('Cross-Section access request မရှိသေးပါ။')}</p> : null}
      {items.map((item) => {
        const active = item.status === 'approved' && !!item.expires_at && new Date(item.expires_at).getTime() > Date.now();
        const ownRequest = item.is_requester === true;
        const canDecide = item.is_owner_section_request === true && !ownRequest;
        return (
          <div className="detail-row" key={item.id}>
            <div>
              <strong>{item.status.toUpperCase()}</strong>
              <div className="cell-muted">{item.ownerSection?.name ?? t('Owner Section')} · {item.requesterSection?.name ?? t('Requester Section')}</div>
              <div className="cell-muted">{item.reason}</div>
              {item.granted_days > 0 ? <div className="cell-muted">{t('ခွင့်ပြုထားသည့်ကာလ')}: {item.granted_days} {t('ရက်')}</div> : null}
              {item.expires_at ? <div className="cell-muted">{t('သက်တမ်းကုန်ဆုံးချိန်')}: {formatUtcDateTime(item.expires_at)}</div> : null}
            </div>
            <div className="record-actions">
              {isOfficer && canDecide && item.status === 'pending' ? (
                <>
                  <button type="button" className="button button-primary button-small" onClick={() => open('approve', item)}>{t('အတည်ပြုရန်')}</button>
                  <button type="button" className="button button-secondary button-small" onClick={() => open('reject', item)}>{t('ငြင်းပယ်ရန်')}</button>
                </>
              ) : null}
              {isOfficer && canDecide && active ? <button type="button" className="button button-secondary button-small" onClick={() => open('revoke', item)}>{t('ခွင့်ပြုချက် ရုပ်သိမ်းရန်')}</button> : null}
              {ownRequest && active ? <button type="button" className="button button-secondary button-small" onClick={() => open('renew', item)}>{t('သက်တမ်းတိုး တောင်းရန်')}</button> : null}
            </div>
          </div>
        );
      })}
      <Modal open={dialog !== null} onClose={() => !busy && setDialog(null)} title={
        dialog === 'request' ? t('Document ဝင်ရောက်ခွင့် တောင်းရန်') :
        dialog === 'approve' ? t('ဝင်ရောက်ခွင့် အတည်ပြုရန်') :
        dialog === 'reject' ? t('ဝင်ရောက်ခွင့် ငြင်းပယ်ရန်') :
        dialog === 'renew' ? t('ဝင်ရောက်ခွင့် သက်တမ်းတိုးရန်') : t('ဝင်ရောက်ခွင့် ရုပ်သိမ်းရန်')
      } footer={
        <>
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => setDialog(null)}>{COPY.cancel}</button>
          <button type="submit" form="cross-section-access-form" className="button button-primary" disabled={busy}>{busy ? t('လုပ်ဆောင်နေသည်…') : COPY.confirm}</button>
        </>
      }>
        <form id="cross-section-access-form" className="form-grid" onSubmit={submit}>
          {error ? <Alert variant="error" title={COPY.actionFailedTitle}>{error}</Alert> : null}
          {dialog === 'approve' ? (
            <Field label={t('ခွင့်ပြုမည့်ရက်အရေအတွက်')} htmlFor="cross-access-days" required>
              <input id="cross-access-days" type="number" min="1" value={duration} onChange={(event) => setDuration(event.target.value)} />
            </Field>
          ) : null}
          <Field label={t('အကြောင်းပြချက်')} htmlFor="cross-access-reason" required>
            <textarea id="cross-access-reason" value={reason} maxLength={500} rows={3} onChange={(event) => setReason(event.target.value)} />
          </Field>
        </form>
      </Modal>
    </section>
  );
}
