import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ToolbarQuery } from '../components/cases/CaseBits';
import { ApiError, getErrorMessage } from '../lib/api';
import {
  casesApi,
  normalizeCaseFileListQuery,
  normalizeHistoryListQuery,
} from '../services/caseManagementApi';
import type {
  CaseFileRecord,
  CaseRecord,
  CaseStatus,
  CaseStatusHistory,
} from '../types/case-management';
import type { QueryParams } from '../types/api';
import { usePaginatedList } from './usePaginatedList';

export const CASE_DETAIL_DEFAULT_QUERY: ToolbarQuery = {
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

export type CaseDetailSection =
  | 'overview'
  | 'status'
  | 'assignments'
  | 'dueDates'
  | 'history'
  | 'files'
  | 'all';

export type CaseDetailList<T> = ReturnType<typeof usePaginatedList<T>>;

function numericFilter(value: string): number | '' {
  if (!value.trim()) {
    return '';
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : '';
}

/**
 * Shared Case detail loading and list-state logic. Both the route workspace
 * and the legacy drawer use this hook so pagination, abort handling, filters,
 * and mutation refreshes stay identical.
 */
export function useCaseDetailData({
  caseId,
  version = 0,
  reloadSignal = 0,
  activeSection = 'all',
  onChanged,
}: {
  caseId: number;
  version?: number;
  reloadSignal?: number;
  activeSection?: CaseDetailSection;
  onChanged?: () => void;
}) {
  const [record, setRecord] = useState<CaseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadStatus, setLoadStatus] = useState<number | null>(null);
  const [localVersion, setLocalVersion] = useState(0);

  const [historyQuery, setHistoryQuery] = useState<ToolbarQuery>(
    CASE_DETAIL_DEFAULT_QUERY,
  );
  const [historyStatus, setHistoryStatus] = useState<CaseStatus | ''>('');
  const [filesQuery, setFilesQuery] = useState<ToolbarQuery>(
    CASE_DETAIL_DEFAULT_QUERY,
  );


  // A route parameter change must never leave filters or a previous record visible.
  useEffect(() => {
    setRecord(null);
    setHistoryQuery(CASE_DETAIL_DEFAULT_QUERY);
    setHistoryStatus('');
    setFilesQuery(CASE_DETAIL_DEFAULT_QUERY);
  }, [caseId]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setRecord(null);
    setLoading(true);
    setLoadError(null);
    setLoadStatus(null);

    casesApi
      .get(caseId, controller.signal)
      .then((result) => {
        if (active) {
          setRecord(result);
        }
      })
      .catch((caught: unknown) => {
        if (active && !controller.signal.aborted) {
          setRecord(null);
          setLoadError(getErrorMessage(caught));
          setLoadStatus(caught instanceof ApiError ? caught.status : null);
        }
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
  }, [caseId, version, localVersion]);

  const historyFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      casesApi.history(
        caseId,
        { ...normalizeHistoryListQuery(query), status: historyStatus },
        signal,
      ),
    [caseId, historyStatus],
  );

  const filesFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      casesApi.files(caseId, normalizeCaseFileListQuery(query), signal),
    [caseId],
  );

  const historyParams = useMemo(() => ({ ...historyQuery }), [historyQuery]);
  const fileParams = useMemo(() => ({ ...filesQuery }), [filesQuery]);

  const allSections = activeSection === 'all';
  const history = usePaginatedList<CaseStatusHistory>(
    historyFetcher,
    historyParams,
    allSections || activeSection === 'status' || activeSection === 'history',
  );
  const files = usePaginatedList<CaseFileRecord>(
    filesFetcher,
    fileParams,
    allSections || activeSection === 'files',
  );

  useEffect(() => {
    if (reloadSignal > 0) {
      files.reload();
    }
  }, [reloadSignal, files.reload]);

  function refreshAll() {
    setLocalVersion((value) => value + 1);
    onChanged?.();
    history.reload();
    files.reload();
  }

  function reloadDetail() {
    setLocalVersion((value) => value + 1);
  }

  return {
    record,
    loading,
    loadError,
    loadStatus,
    localVersion,
    reloadDetail,
    refreshAll,
    historyQuery,
    setHistoryQuery,
    historyStatus,
    setHistoryStatus,
    history,
    filesQuery,
    setFilesQuery,
    files,
  };
}
