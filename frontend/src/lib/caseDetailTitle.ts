/**
 * Route-level Case title registry.
 *
 * The Case Detail page is the only place that knows the server-generated case
 * number. It publishes that label here so the app shell breadcrumb and the
 * document title can stay meaningful on direct URLs and refresh. This is UI
 * state only; the server remains authoritative for all Case data.
 */
const labels = new Map<number, string>();
const listeners = new Set<() => void>();
let version = 0;

export function setCaseDetailLabel(caseId: number, caseNumber: string): void {
  if (labels.get(caseId) === caseNumber) {
    return;
  }
  labels.set(caseId, caseNumber);
  version += 1;
  listeners.forEach((listener) => listener());
}

export function getCaseDetailLabel(caseId: number): string | null {
  return labels.get(caseId) ?? null;
}

export function subscribeCaseDetailLabels(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCaseDetailLabelVersion(): number {
  return version;
}
