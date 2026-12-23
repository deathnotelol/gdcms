import { useCallback, useEffect, useMemo, useState } from 'react';

import { createPagination, getErrorMessage } from '../lib/api';
import type { PaginatedResponse, QueryParams } from '../types/api';

export type PaginatedFetcher<T> = (
  query: QueryParams,
  signal: AbortSignal,
) => Promise<PaginatedResponse<T>>;

/**
 * Small list-state helper for the backend's `{ data, pagination }` envelope.
 * Aborts stale requests when filters or pages change.
 */
export function usePaginatedList<T>(
  fetcher: PaginatedFetcher<T>,
  query: QueryParams,
  enabled = true,
) {
  const [data, setData] = useState<T[]>([]);
  const [pagination, setPagination] = useState(createPagination());
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const queryKey = useMemo(() => JSON.stringify(query), [query]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      setHasLoaded(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setHasLoaded(false);
    setError(null);

    fetcher(JSON.parse(queryKey) as QueryParams, controller.signal)
      .then((response) => {
        if (!active) {
          return;
        }
        setData(response.data ?? []);
        setPagination(response.pagination ?? createPagination());
        setHasLoaded(true);
      })
      .catch((caught: unknown) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setError(getErrorMessage(caught));
        setHasLoaded(true);
        setData([]);
        setPagination(createPagination());
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, queryKey, reloadToken, fetcher]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { data, pagination, loading, hasLoaded, error, reload };
}
