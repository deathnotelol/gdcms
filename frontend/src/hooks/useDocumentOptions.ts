import { useEffect, useState } from 'react';

import { getErrorMessage } from '../lib/api';
import { caseLabel, caseFileLabel } from '../lib/step6';
import { casesApi, caseFilesApi } from '../services/caseManagementApi';
import {
  incomingLettersApi,
  normalizeIncomingLetterListQuery,
} from '../services/documentsApi';
import {
  normalizeCaseFileListQuery,
  normalizeCaseListQuery,
} from '../services/caseManagementApi';
import type {
  CaseFileRecord,
  CaseRecord,
  CaseStatus,
} from '../types/case-management';
import type {
  IncomingLetter,
  SecurityClassification,
} from '../types/documents';

export interface CaseOption {
  id: number;
  label: string;
  status: CaseStatus;
  classification: SecurityClassification;
}

export interface CaseFileOption {
  id: number;
  caseId: number;
  label: string;
  classification: SecurityClassification;
}

export interface LetterOption {
  id: number;
  label: string;
}

export interface DocumentOptionsState {
  cases: CaseOption[];
  caseFiles: CaseFileOption[];
  letters: LetterOption[];
  loading: boolean;
  error: string | null;
}

const EMPTY_STATE: DocumentOptionsState = {
  cases: [],
  caseFiles: [],
  letters: [],
  loading: true,
  error: null,
};

/** Scope-filtered, human-readable selectors shared by document screens. */
export function useDocumentOptions(enabled = true): DocumentOptionsState {
  const [state, setState] = useState<DocumentOptionsState>(EMPTY_STATE);

  useEffect(() => {
    if (!enabled) {
      setState({ ...EMPTY_STATE, loading: false });
      return;
    }

    const controller = new AbortController();
    let active = true;
    setState({ ...EMPTY_STATE, loading: true });

    void Promise.allSettled([
      casesApi.list(normalizeCaseListQuery({ page: 1, limit: 100 }), controller.signal),
      caseFilesApi.list(
        normalizeCaseFileListQuery({ page: 1, limit: 100 }),
        controller.signal,
      ),
      incomingLettersApi.list(
        normalizeIncomingLetterListQuery({ page: 1, limit: 100 }),
        controller.signal,
      ),
    ]).then(([casesResult, filesResult, lettersResult]) => {
      if (!active) return;

      const caseOptions: CaseOption[] =
        casesResult.status === 'fulfilled'
          ? casesResult.value.data.map((record: CaseRecord) => ({
              id: record.id,
              label: caseLabel(
                {
                  id: record.id,
                  case_number: record.case_number,
                  title: record.title,
                  status: record.status,
                  priority: record.priority,
                  department_id: record.department_id,
                  section_id: record.section_id,
                },
                record.id,
              ),
              status: record.status,
              classification: record.classification,
            }))
          : [];

      const caseFileOptions: CaseFileOption[] =
        filesResult.status === 'fulfilled'
          ? filesResult.value.data.map((record: CaseFileRecord) => ({
              id: record.id,
              caseId: record.case_id,
              label: caseFileLabel(
                {
                  id: record.id,
                  case_id: record.case_id,
                  file_reference: record.file_reference,
                  file_number: record.file_number,
                  file_name: record.file_name,
                  status: record.status,
                },
                record.id,
              ),
              classification: record.classification,
            }))
          : [];

      const letterOptions: LetterOption[] =
        lettersResult.status === 'fulfilled'
          ? lettersResult.value.data.map((record: IncomingLetter) => ({
              id: record.id,
              label: `${record.registry_number} — ${record.subject}`,
            }))
          : [];

      const firstError = [casesResult, filesResult, lettersResult].find(
        (result) => result.status === 'rejected',
      );
      setState({
        cases: caseOptions,
        caseFiles: caseFileOptions,
        letters: letterOptions,
        loading: false,
        error:
          firstError?.status === 'rejected'
            ? getErrorMessage(firstError.reason)
            : null,
      });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled]);

  return state;
}
