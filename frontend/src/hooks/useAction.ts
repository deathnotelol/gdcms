import { useCallback, useState } from 'react';

import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../lib/api';
import { COPY } from '../lib/i18n';

interface SuccessNotice {
  title: string;
  message?: string;
}

/** Shared busy/error/toast handling for organization mutations. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(
      action: () => Promise<T>,
      success?: SuccessNotice,
    ): Promise<T | null> => {
      setBusy(true);
      setError(null);

      try {
        const result = await action();
        if (success) {
          toast.success(success.title, success.message);
        }
        return result;
      } catch (caught) {
        const message = getErrorMessage(caught);
        setError(message);
        toast.error(COPY.actionFailedTitle, message);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );

  const clearError = useCallback(() => setError(null), []);

  return { busy, error, run, clearError };
}
