import { t } from '../../lib/i18n';
import { useCallback, useMemo, useRef, useState } from 'react';

import {
  ActiveBadge,
  AssignmentSourceBadge,
  BooleanBadge,
} from '../../components/organization/DomainBadges';
import {
  DepartmentPicker,
  DetailGrid,
  PageSection,
  ReadOnlyNotice,
  ScopeNote,
  SectionPicker,
  UserPicker,
} from '../../components/organization/OrganizationBits';
import { DateRangeFilter } from '../../components/organization/DateRangeFilter';
import {
  HistoryPagingFields,
  HistoryToolbar,
} from '../../components/organization/HistoryToolbar';
import {
  QuickSearchField,
  directoryUserLabel,
  filterChip,
  matchesQuickSearch,
} from '../../components/organization/ProgressiveFilters';
import {
  Badge,
  ConfirmDialog,
  DataTable,
  ErrorNotice,
  Field,
  Modal,
  Pagination,
  RowActions,
  TableSkeleton,
  type ActionItem,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useAction } from '../../hooks/useAction';
import type { OrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getErrorMessage } from '../../lib/api';
import {
  formatUtcDate,
  formatUtcDateTime,
  validateDateRange,
} from '../../lib/date';
import { formatRoleLabel } from '../../lib/navigation';
import {
  departmentLabel,
  sectionLabel,
  userLabel,
  userSubLabel,
} from '../../lib/organization';
import { userSectionAssignmentsApi } from '../../services/organizationApi';
import type { QueryParams } from '../../types/api';
import type {
  AssignmentScopeQuery,
  HistoryQuery,
  UserSectionAssignment,
} from '../../types/organization';

interface CorrectionRosterMember {
  userId: number;
  assignmentId: number;
  label: string;
  username: string;
  roleCode: string | null;
  isResponsibleOfficer: boolean;
}

interface CorrectionRosterBaseline {
  members: CorrectionRosterMember[];
  responsibleId: string;
}

interface CorrectionCandidate {
  userId: number;
  label: string;
  username: string;
  roleCode: string | null;
  isCurrentMember: boolean;
}

interface CorrectionRosterRow {
  userId: number;
  assignmentId: number | null;
  label: string;
  roleCode: string | null;
  isCurrentMember: boolean;
  isResponsibleOfficer: boolean;
  isNewMember: boolean;
}

export function SectionAssignmentsPanel({
  directory,
}: {
  directory: OrganizationDirectory;
}) {
  const { sections, departments, users } = directory;
  const { hasRole } = useAuth();
  const isAdmin = hasRole('system_administrator');
  const { busy, error: actionError, run, clearError } = useAction();

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [userId, setUserId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [mine, setMine] = useState(false);
  const [detail, setDetail] = useState<UserSectionAssignment | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [initialOpen, setInitialOpen] = useState(false);
  const [ending, setEnding] = useState<UserSectionAssignment | null>(null);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionSectionId, setCorrectionSectionId] = useState('');
  const [correctionUserIds, setCorrectionUserIds] = useState<number[]>([]);
  const [correctionResponsibleId, setCorrectionResponsibleId] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionAddUserId, setCorrectionAddUserId] = useState('');
  const [correctionAddedMembers, setCorrectionAddedMembers] = useState<
    CorrectionCandidate[]
  >([]);
  const [correctionBaseline, setCorrectionBaseline] =
    useState<CorrectionRosterBaseline | null>(null);
  const [correctionLoading, setCorrectionLoading] = useState(false);
  const [correctionRosterError, setCorrectionRosterError] = useState<string | null>(
    null,
  );
  const [correctionCandidates, setCorrectionCandidates] = useState<
    CorrectionCandidate[]
  >([]);
  const [correctionCandidateLoading, setCorrectionCandidateLoading] =
    useState(false);
  const [correctionCandidateError, setCorrectionCandidateError] = useState<
    string | null
  >(null);
  const [correctionConfirmOpen, setCorrectionConfirmOpen] = useState(false);
  const correctionLoadRequest = useRef(0);
  const correctionCandidateRequest = useRef(0);
  const correctionRosterController = useRef<AbortController | null>(null);
  const correctionCandidateController = useRef<AbortController | null>(null);
  const correctionSubmitting = useRef(false);
  const [form, setForm] = useState({
    userId: '',
    sectionId: '',
    responsible: false,
    reason: '',
  });

  const selectedInitialSection =
    sections.find((section) => String(section.id) === form.sectionId) ?? null;
  const initialUsers = users.filter((user) => {
    const eligibleRole =
      user.roleCode === 'officer' || user.roleCode === 'staff';
    const sameDepartment =
      !selectedInitialSection ||
      Number(user.departmentId) ===
        Number(selectedInitialSection.department_id);
    return user.isActive && eligibleRole && sameDepartment;
  });

  const dateRange = validateDateRange({ fromDate, toDate });
  const query = {
    from_date: dateRange.fromDate,
    to_date: dateRange.toDate,
    page,
    limit,
    ...(mine
      ? {}
      : {
          user_id: userId ? Number(userId) : undefined,
          section_id: sectionId ? Number(sectionId) : undefined,
          department_id: departmentId ? Number(departmentId) : undefined,
        }),
  };

  const fetcher = useCallback(
    (apiQuery: QueryParams, signal: AbortSignal) =>
      mine
        ? userSectionAssignmentsApi.mine(apiQuery as HistoryQuery, signal)
        : userSectionAssignmentsApi.list(apiQuery as AssignmentScopeQuery, signal),
    [mine],
  );

  const { data, pagination, loading, error, reload } = usePaginatedList(
    fetcher,
    query,
  );

  const visibleData = search.trim()
    ? data.filter((row) =>
        matchesQuickSearch(
          [
            userLabel(row.user),
            userSubLabel(row.user),
            sectionLabel(row.section, row.section_id),
            row.section?.department
              ? `${row.section.department.code} — ${row.section.department.name}`
              : '',
            row.change_reason,
            row.assignment_source,
            row.start_date,
            row.end_date,
          ],
          search,
        ),
      )
    : data;

  const selectedUser = users.find((user) => String(user.id) === userId);
  const selectedSection = sections.find(
    (section) => String(section.id) === sectionId,
  );
  const selectedDepartment = departments.find(
    (department) => String(department.id) === departmentId,
  );
  const correctionSection = sections.find(
    (section) => String(section.id) === correctionSectionId,
  );
  const correctionSectionDepartment = departments.find(
    (department) =>
      String(department.id) === String(correctionSection?.department_id),
  );
  const correctionRosterRows = useMemo<CorrectionRosterRow[]>(() => {
    const existingRows = (correctionBaseline?.members ?? []).map((member) => ({
      userId: member.userId,
      assignmentId: member.assignmentId,
      label: member.label,
      roleCode: member.roleCode,
      isCurrentMember: true,
      isResponsibleOfficer: member.isResponsibleOfficer,
      isNewMember: false,
    }));
    const addedRows = correctionAddedMembers
      .filter((member) => correctionUserIds.includes(member.userId))
      .map((member) => ({
        userId: member.userId,
        assignmentId: null,
        label: member.label,
        roleCode: member.roleCode,
        isCurrentMember: false,
        isResponsibleOfficer: false,
        isNewMember: true,
      }));
    return [...existingRows, ...addedRows];
  }, [correctionBaseline, correctionAddedMembers, correctionUserIds]);
  const selectedCorrectionRows = correctionRosterRows.filter((row) =>
    correctionUserIds.includes(row.userId),
  );
  const addableCorrectionCandidates = correctionCandidates.filter(
    (candidate) =>
      !candidate.isCurrentMember &&
      !correctionUserIds.includes(candidate.userId) &&
      ['officer', 'staff'].includes(candidate.roleCode ?? ''),
  );
  const duplicatedCorrectionNames = new Set(
    addableCorrectionCandidates
      .map((candidate) => candidate.label)
      .filter(
        (label, index, labels) =>
          labels.indexOf(label) !== index ||
          correctionRosterRows.some((row) => row.label === label),
      ),
  );

  function correctionOptionLabel(candidate: CorrectionCandidate): string {
    const name =
      candidate.username && duplicatedCorrectionNames.has(candidate.label)
        ? `${candidate.label} (${candidate.username})`
        : candidate.label;
    return `${name} — ${formatRoleLabel(candidate.roleCode)}`;
  }

  const addedCorrectionUsers = selectedCorrectionRows.filter(
    (row) => row.isNewMember,
  );
  const removedCorrectionUsers =
    correctionBaseline?.members.filter(
      (member) => !correctionUserIds.includes(member.userId),
    ) ?? [];
  const currentResponsibleId = correctionBaseline?.responsibleId ?? '';
  const hasCorrectionResponsible = selectedCorrectionRows.some(
    (row) =>
      row.roleCode === 'officer' &&
      String(row.userId) === correctionResponsibleId,
  );
  const hasCorrectionStaff = selectedCorrectionRows.some(
    (row) => row.roleCode === 'staff',
  );
  const responsibleChanged = currentResponsibleId !== correctionResponsibleId;
  const hasCorrectionChanges =
    addedCorrectionUsers.length > 0 ||
    removedCorrectionUsers.length > 0 ||
    responsibleChanged;
  const destructiveCorrection =
    removedCorrectionUsers.length > 0 ||
    ((Boolean(currentResponsibleId) || Boolean(correctionResponsibleId)) &&
      responsibleChanged);

  function correctionUserLabel(userId: number): string {
    const baselineMember = correctionBaseline?.members.find(
      (member) => member.userId === userId,
    );

    if (baselineMember) {
      return baselineMember.label;
    }

    const candidate = correctionCandidates.find(
      (entry) => entry.userId === userId,
    );
    if (candidate) {
      return candidate.label;
    }

    const user = users.find((entry) => entry.id === userId);
    return user
      ? directoryUserLabel(user, user.username)
      : t('မသိရှိသော အသုံးပြုသူ');
  }

  function correctionDiffSummary() {
    return (
      <div className="org-correction-diff">
        {addedCorrectionUsers.length ? (
          <p className="org-correction-diff-row">
            <strong>{t('ထည့်သွင်းမည့် အသုံးပြုသူများ')}:</strong>{' '}
            {addedCorrectionUsers.map((row) => row.label).join(', ')}
          </p>
        ) : null}
        {removedCorrectionUsers.length ? (
          <p className="org-correction-diff-row org-correction-diff-removed">
            <strong>{t('ဖယ်ရှားမည့် အသုံးပြုသူများ')}:</strong>{' '}
            {removedCorrectionUsers
              .map((member) => member.label)
              .join(', ')}
          </p>
        ) : null}
        {responsibleChanged ? (
          <>
            <p className="org-correction-diff-row">
              <strong>{t('လက်ရှိ တာဝန်ခံ အရာရှိ')}:</strong>{' '}
              {currentResponsibleId
                ? correctionUserLabel(Number(currentResponsibleId))
                : t('မရှိပါ')}
            </p>
            <p className="org-correction-diff-row">
              <strong>{t('တာဝန်ခံ အရာရှိ အသစ်')}:</strong>{' '}
              {correctionResponsibleId
                ? correctionUserLabel(Number(correctionResponsibleId))
                : t('မရှိပါ')}
            </p>
          </>
        ) : null}
        {!hasCorrectionChanges ? (
          <p className="cell-muted">{t('ပြောင်းလဲမှု မရှိပါ')}</p>
        ) : null}
      </div>
    );
  }

  async function openDetail(row: UserSectionAssignment): Promise<void> {
    setDetailLoading(true);
    const result = await run(
      () =>
        mine
          ? userSectionAssignmentsApi.mineById(row.id)
          : userSectionAssignmentsApi.get(row.id, query as AssignmentScopeQuery),
      undefined,
    );
    setDetailLoading(false);
    if (result) {
      setDetail(result);
    }
  }

  function openInitial(): void {
    clearError();
    setForm({ userId: '', sectionId: '', responsible: false, reason: '' });
    setInitialOpen(true);
  }

  function openEnd(row: UserSectionAssignment): void {
    clearError();
    setEnding(row);
    setForm((current) => ({ ...current, reason: '' }));
  }

  function closeCorrection(): void {
    correctionRosterController.current?.abort();
    correctionCandidateController.current?.abort();
    correctionLoadRequest.current += 1;
    correctionCandidateRequest.current += 1;
    setCorrectionOpen(false);
  }

  function openCorrection(): void {
    clearError();
    closeCorrection();
    const initialSectionId = sectionId;
    setCorrectionSectionId(initialSectionId);
    setCorrectionUserIds([]);
    setCorrectionResponsibleId('');
    setCorrectionReason('');
    setCorrectionAddUserId('');
    setCorrectionAddedMembers([]);
    setCorrectionBaseline(null);
    setCorrectionLoading(false);
    setCorrectionRosterError(null);
    setCorrectionCandidates([]);
    setCorrectionCandidateLoading(false);
    setCorrectionCandidateError(null);
    setCorrectionConfirmOpen(false);
    setCorrectionOpen(true);

    if (initialSectionId) {
      void loadCorrectionRoster(initialSectionId);
    }
  }

  async function loadCorrectionRoster(sectionValue: string): Promise<void> {
    const requestId = ++correctionLoadRequest.current;
    correctionRosterController.current?.abort();
    const controller = new AbortController();
    correctionRosterController.current = controller;

    setCorrectionSectionId(sectionValue);
    setCorrectionUserIds([]);
    setCorrectionResponsibleId('');
    setCorrectionBaseline(null);
    setCorrectionAddedMembers([]);
    setCorrectionCandidates([]);
    setCorrectionRosterError(null);
    setCorrectionCandidateError(null);
    setCorrectionReason('');
    setCorrectionAddUserId('');

    if (!sectionValue) {
      setCorrectionLoading(false);
      return;
    }

    setCorrectionLoading(true);
    try {
      const response =
        await userSectionAssignmentsApi.administrativeRoster(
          Number(sectionValue),
          controller.signal,
        );

      if (requestId !== correctionLoadRequest.current) {
        return;
      }

      const members = response.members.map((member) => ({
        userId: Number(member.user?.id),
        assignmentId: Number(member.assignment_id),
        label: userLabel(member.user),
        username: member.user?.username ?? '',
        roleCode: member.user?.roleCode ?? null,
        isResponsibleOfficer: member.is_responsible_officer,
      }));
      const responsible = response.members.find(
        (member) => member.is_responsible_officer,
      );

      setCorrectionBaseline({
        members,
        responsibleId: responsible?.user
          ? String(responsible.user.id)
          : '',
      });
      setCorrectionUserIds(members.map((member) => member.userId));
      setCorrectionResponsibleId(
        responsible?.user ? String(responsible.user.id) : '',
      );
      setCorrectionRosterError(null);
      void loadCorrectionCandidates(sectionValue);
    } catch (caught) {
      if (
        requestId !== correctionLoadRequest.current ||
        controller.signal.aborted
      ) {
        return;
      }
      setCorrectionBaseline(null);
      setCorrectionUserIds([]);
      setCorrectionResponsibleId('');
      setCorrectionRosterError(getErrorMessage(caught));
    } finally {
      if (requestId === correctionLoadRequest.current) {
        setCorrectionLoading(false);
      }
    }
  }

  async function loadCorrectionCandidates(sectionValue: string): Promise<void> {
    const requestId = ++correctionCandidateRequest.current;
    correctionCandidateController.current?.abort();
    const controller = new AbortController();
    correctionCandidateController.current = controller;

    if (!sectionValue) {
      setCorrectionCandidates([]);
      setCorrectionCandidateLoading(false);
      setCorrectionCandidateError(null);
      return;
    }

    setCorrectionCandidateLoading(true);
    setCorrectionCandidateError(null);
    try {
      const response =
        await userSectionAssignmentsApi.administrativeCandidates(
          Number(sectionValue),
          '',
          controller.signal,
        );

      if (requestId !== correctionCandidateRequest.current) {
        return;
      }

      setCorrectionCandidates(
        response.candidates.map((candidate) => ({
          userId: Number(candidate.user?.id),
          label: userLabel(candidate.user),
          username: candidate.user?.username ?? '',
          roleCode: candidate.user?.roleCode ?? null,
          isCurrentMember: candidate.is_current_member,
        })),
      );
    } catch (caught) {
      if (
        requestId !== correctionCandidateRequest.current ||
        controller.signal.aborted
      ) {
        return;
      }
      setCorrectionCandidates([]);
      setCorrectionCandidateError(getErrorMessage(caught));
    } finally {
      if (requestId === correctionCandidateRequest.current) {
        setCorrectionCandidateLoading(false);
      }
    }
  }

  function toggleCorrectionUser(userId: number): void {
    const wasSelected = correctionUserIds.includes(userId);
    const next = wasSelected
      ? correctionUserIds.filter((id) => id !== userId)
      : [...correctionUserIds, userId];
    setCorrectionUserIds(next);
    if (wasSelected) {
      setCorrectionAddedMembers((current) =>
        current.filter((member) => member.userId !== userId),
      );
    }
    if (
      correctionResponsibleId &&
      !next.includes(Number(correctionResponsibleId))
    ) {
      setCorrectionResponsibleId('');
    }
  }

  function addCorrectionMember(candidate: CorrectionCandidate): void {
    const userId = Number(candidate.userId);
    if (
      !userId ||
      candidate.isCurrentMember ||
      correctionUserIds.includes(userId) ||
      !['officer', 'staff'].includes(candidate.roleCode ?? '')
    ) {
      return;
    }

    setCorrectionAddedMembers((current) =>
      current.some((member) => member.userId === userId)
        ? current
        : [
            ...current,
            { ...candidate, userId, isCurrentMember: false },
          ],
    );
    setCorrectionUserIds((current) =>
      current.includes(userId) ? current : [...current, userId],
    );
    setCorrectionAddUserId('');
  }

  function requestCorrectionSubmit(): void {
    if (
      busy ||
      correctionSubmitting.current ||
      !correctionSection ||
      correctionLoading ||
      correctionRosterError ||
      !correctionUserIds.length ||
      !correctionReason.trim() ||
      !hasCorrectionChanges
    ) {
      return;
    }
    if (
      correctionSection.is_active &&
      (!hasCorrectionResponsible || !hasCorrectionStaff)
    ) {
      return;
    }

    if (destructiveCorrection) {
      setCorrectionConfirmOpen(true);
      return;
    }

    void performCorrection();
  }

  async function performCorrection(): Promise<void> {
    if (
      !correctionSection ||
      correctionSubmitting.current ||
      busy ||
      correctionLoading ||
      correctionRosterError ||
      !correctionReason.trim() ||
      !hasCorrectionChanges
    ) {
      return;
    }

    correctionSubmitting.current = true;
    try {
      const result = await run(
        () =>
          userSectionAssignmentsApi.administrativeCorrection({
            section_id: correctionSection.id,
            assignments: correctionUserIds.map((userId) => ({
              user_id: userId,
              is_responsible_officer:
                String(userId) === correctionResponsibleId,
            })),
            reason: correctionReason.trim(),
          }),
        { title: t("ဌာနခွဲ ဝန်ထမ်း ပြင်ဆင်ပြီး") },
      );
      if (result) {
        setCorrectionConfirmOpen(false);
        closeCorrection();
        reload();
        directory.reload();
      }
    } finally {
      correctionSubmitting.current = false;
    }
  }

  async function submitInitial(): Promise<void> {
    if (!form.userId || !form.sectionId || !form.reason.trim()) {
      return;
    }
    const result = await run(
      () =>
        userSectionAssignmentsApi.initialSetup({
          user_id: Number(form.userId),
          section_id: Number(form.sectionId),
          is_responsible_officer: form.responsible,
          reason: form.reason.trim(),
        }),
      { title: t("ဌာနခွဲ ကနဦး တာဝန်ခွဲဝေမှု မှတ်တမ်းတင်ပြီး") },
    );
    if (result) {
      setInitialOpen(false);
      reload();
    }
  }

  async function submitEnd(): Promise<void> {
    if (!ending || !form.reason.trim()) {
      return;
    }
    const result = await run(
      () =>
        userSectionAssignmentsApi.deactivate(ending.id, {
          reason: form.reason.trim(),
        }),
      { title: t("ဌာနခွဲ တာဝန်ခွဲဝေမှု အသက်မဝင်ဖြစ်ပြီး") },
    );
    if (result) {
      setEnding(null);
      reload();
    }
  }

  return (
    <>
      {isAdmin ? (
        <div className="org-panel-actions">
          <button
            type="button"
            className="button button-primary"
            onClick={openInitial}
          >
            {t("ကနဦး တာဝန်ခွဲဝေမှု")}
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={openCorrection}
          >
            {t("ဌာနခွဲ ဝန်ထမ်း ပြင်ဆင်ရန်")}
          </button>
        </div>
      ) : null}

      <ScopeNote variant="workspace">
        {t("ဌာနခွဲ လွှဲပြောင်းမှုများကို တိုက်ရိုက် API ခေါ်ဆိုမှုမဟုတ်ဘဲ တာဝန်ခွဲဝေမှု တောင်းဆိုမှုများမှတစ်ဆင့် ဆောင်ရွက်ပါသည်။ ဌာနခွဲ အသက်ဝင်နေချိန်တွင် နောက်ဆုံး အသက်ဝင်ဝန်ထမ်း သို့မဟုတ် တာဝန်ခံအရာရှိကို အသက်မဝင်စေခြင်းကို ဆာဗာမှ တားဆီးပါသည်။")}</ScopeNote>

      <HistoryToolbar
        search={
          <QuickSearchField
            id="section-assignment-search"
            value={search}
            onChange={(value) => setSearch(value)}
          />
        }
        quickFilters={
          <SectionPicker
            id="section-assignment-section"
            label={t("ဌာနခွဲ")}
            value={sectionId}
            onChange={(value) => {
              setPage(1);
              setSectionId(value);
            }}
            sections={sections}
            placeholder={t("ဌာနခွဲအားလုံး")}
            disabled={mine}
          />
        }
        advancedFilters={
          <>
            <DateRangeFilter
              idPrefix="history-range"
              fromDate={fromDate}
              toDate={toDate}
              onChange={(range) => {
                setPage(1);
                setFromDate(range.fromDate);
                setToDate(range.toDate);
              }}
              onReset={() => {
                setPage(1);
                setFromDate('');
                setToDate('');
              }}
            />
            <UserPicker
              id="section-assignment-user"
              label={t("ဆိုင်ရာ အသုံးပြုသူ")}
              value={userId}
              onChange={(value) => {
                setPage(1);
                setUserId(value);
              }}
              users={users}
              sections={sections}
              disabled={mine}
            />
            <DepartmentPicker
              id="section-assignment-department"
              label={t("ဌာန")}
              value={departmentId}
              onChange={(value) => {
                setPage(1);
                setDepartmentId(value);
              }}
              departments={departments}
              placeholder={t("ဌာနအားလုံး")}
              disabled={mine}
            />
            <HistoryPagingFields
              page={page}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={setLimit}
            />
          </>
        }
        activeFilters={[
          filterChip('search', t("ရှာဖွေရန်"), search, () => setSearch('')),
          filterChip(
            'mine',
            t("ကျွန်ုပ်၏ မှတ်တမ်း"),
            mine ? t("ဟုတ်ပါသည်") : '',
            () => {
              setPage(1);
              setMine(false);
            },
          ),
          filterChip(
            'dates',
            t("ရက်စွဲများ"),
            [fromDate, toDate].filter(Boolean).join(' – '),
            () => {
              setPage(1);
              setFromDate('');
              setToDate('');
            },
          ),
          mine
            ? null
            : filterChip(
                'section',
                t("ဌာနခွဲ"),
                selectedSection ? sectionLabel(selectedSection, null) : sectionId,
                () => {
                  setPage(1);
                  setSectionId('');
                },
              ),
          mine
            ? null
            : filterChip(
                'user',
                t("ဆိုင်ရာ အသုံးပြုသူ"),
                directoryUserLabel(selectedUser, userId),
                () => {
                  setPage(1);
                  setUserId('');
                },
              ),
          mine
            ? null
            : filterChip(
                'department',
                t("ဌာန"),
                selectedDepartment
                  ? departmentLabel(selectedDepartment, null)
                  : departmentId,
                () => {
                  setPage(1);
                  setDepartmentId('');
                },
              ),
        ]}
        onClearAll={() => {
          setPage(1);
          setLimit(20);
          setSearch('');
          setMine(false);
          setFromDate('');
          setToDate('');
          setUserId('');
          setSectionId('');
          setDepartmentId('');
        }}
        onResetAdvanced={() => {
          setPage(1);
          setLimit(20);
          setFromDate('');
          setToDate('');
          setUserId('');
          setDepartmentId('');
        }}
        mine={mine}
        onMineChange={(next) => {
          setPage(1);
          setMine(next);
        }}
      />

      <ErrorNotice error={error} onRetry={reload} variant="workspace" />

      <PageSection
        variant="workspace"
        title={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု မှတ်တမ်း")}
        subtitle={t("လုံခြုံသော အသုံးပြုသူနှင့် တာဝန်ပေးသူ အချက်အလက်များသာ ပါဝင်ပါသည်။ ရက်စွဲများကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။")}
      >
        {loading ? (
          <TableSkeleton rows={5} columns={5} variant="workspace" />
        ) : (
          <>
            <DataTable
              variant="workspace"
              rowKey={(row) => row.id}
              data={visibleData}
              columns={[
                {
                  key: 'user',
                  header: t("အသုံးပြုသူ"),
                  dataLabel: t("အသုံးပြုသူ"),
                  width: '19%',
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{userLabel(row.user)}</strong>
                      <span className="cell-muted">{userSubLabel(row.user)}</span>
                    </div>
                  ),
                },
                {
                  key: 'section',
                  header: t("ဌာနခွဲ / ဌာန"),
                  dataLabel: t("ဌာနခွဲ / ဌာန"),
                  width: '25%',
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{sectionLabel(row.section, row.section_id)}</strong>
                      <span className="cell-muted">
                        {row.section?.department
                          ? `${row.section.department.code} — ${row.section.department.name}`
                          : t("ဌာန အချက်အလက် မရနိုင်ပါ")}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: t("အခြေအနေ"),
                  dataLabel: t("အခြေအနေ"),
                  width: '23%',
                  render: (row) => (
                    <div className="cell-badges">
                      <ActiveBadge active={row.is_active} />
                      <BooleanBadge
                        value={row.is_responsible_officer}
                        trueLabel={t("ဟုတ်ပါသည်")}
                        falseLabel={t("မဟုတ်ပါ")}
                        variant="brand"
                      />
                      <AssignmentSourceBadge source={row.assignment_source} />
                    </div>
                  ),
                },
                {
                  key: 'details',
                  header: t("ရက်စွဲနှင့် အကြောင်းပြချက်"),
                  dataLabel: t("ရက်စွဲနှင့် အကြောင်းပြချက်"),
                  width: '23%',
                  title: (row) => row.change_reason || undefined,
                  render: (row) => (
                    <div className="cell-stack">
                      <span>{formatUtcDate(row.start_date)}</span>
                      <span className="cell-muted">
                        {row.end_date ? formatUtcDate(row.end_date) : t("ဆုံးရက် မရှိပါ")}
                      </span>
                      <span className="cell-muted cell-clamp">{row.change_reason}</span>
                    </div>
                  ),
                },
                {
                  key: 'actions',
                  header: t("လုပ်ဆောင်ချက်များ"),
                  dataLabel: '',
                  align: 'right',
                  width: '10%',
                  render: (row) => {
                    const actions: ActionItem[] = [
                      {
                        label: t("ကြည့်ရှုရန်"),
                        icon: 'eye',
                        tone: 'view',
                        onClick: () => openDetail(row),
                        disabled: detailLoading,
                      },
                    ];
                    if (isAdmin && row.is_active) {
                      actions.push({
                        label: t("အသက်မဝင်စေရန်"),
                        tone: 'warning',
                        onClick: () => openEnd(row),
                      });
                    }
                    return <RowActions items={actions} visibleCount={2} />;
                  },
                },
              ]}
              emptyTitle={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု မရှိပါ")}
              emptyDescription={t("ကနဦး တာဝန်ခွဲဝေမှု မှတ်တမ်းတင်ပါ သို့မဟုတ် စစ်ထုတ်မှုများ ညှိပါ။")}
            />
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
              disabled={loading}
              variant="workspace"
            />
          </>
        )}
      </PageSection>

      <Modal
        open={initialOpen}
        onClose={() => setInitialOpen(false)}
        title={t("ဌာနခွဲ ကနဦး တာဝန်ခွဲဝေမှု")}
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setInitialOpen(false)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}</button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitInitial}
              disabled={busy || !form.userId || !form.sectionId || !form.reason.trim()}
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("တာဝန်ခွဲဝေမှု မှတ်တမ်းတင်ရန်")}</button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        <AlertBox>
          {t("လုပ်ငန်းလည်ပတ်နေသော ဌာနခွဲသို့ အရာရှိနှင့် ဝန်ထမ်းများကိုသာ တာဝန်ပေးနိုင်ပါသည်။ အသုံးပြုသူနှင့် ဌာနခွဲတို့သည် အမြဲတမ်း ဌာနတူညီရမည်။")}</AlertBox>
        <div className="form-grid">
          <UserPicker
            id="section-initial-user"
            value={form.userId}
            onChange={(value) => setForm((current) => ({ ...current, userId: value }))}
            users={initialUsers}
            required
          />
          <SectionPicker
            id="section-initial-section"
            value={form.sectionId}
            onChange={(value) =>
              setForm((current) => {
                const section = sections.find(
                  (candidate) => String(candidate.id) === value,
                );
                const user = users.find(
                  (candidate) => String(candidate.id) === current.userId,
                );
                const stillEligible =
                  !!section &&
                  !!user &&
                  user.isActive &&
                  (user.roleCode === 'officer' || user.roleCode === 'staff') &&
                  Number(user.departmentId) === Number(section.department_id);

                return {
                  ...current,
                  sectionId: value,
                  userId: stillEligible ? current.userId : '',
                  responsible:
                    stillEligible && user?.roleCode === 'officer'
                      ? current.responsible
                      : false,
                };
              })
            }
            sections={sections}
            required
          />
          <div className="checkbox-row">
            <input
              id="section-initial-responsible"
              type="checkbox"
              checked={form.responsible}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  responsible: event.target.checked,
                }))
              }
            />
            <label htmlFor="section-initial-responsible">
              {t("တာဝန်ခံ အရာရှိအဖြစ် တာဝန်ပေးရန် (အရာရှိ အခန်းကဏ္ဍသာ)")}</label>
          </div>
          <Field label={t("အကြောင်းပြချက်")} htmlFor="section-initial-reason" required>
            <textarea
              id="section-initial-reason"
              value={form.reason}
              maxLength={500}
              onChange={(event) =>
                setForm((current) => ({ ...current, reason: event.target.value }))
              }
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={correctionOpen}
        onClose={closeCorrection}
        title={t("ဌာနခွဲ ဝန်ထမ်း တာဝန်ခွဲဝေမှု ပြင်ဆင်ရန်")}
        wide
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={closeCorrection}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={requestCorrectionSubmit}
              disabled={
                busy ||
                correctionSubmitting.current ||
                correctionLoading ||
                Boolean(correctionRosterError) ||
                !correctionSection ||
                !correctionUserIds.length ||
                !correctionReason.trim() ||
                !hasCorrectionChanges ||
                (correctionSection?.is_active &&
                  (!hasCorrectionResponsible || !hasCorrectionStaff))
              }
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("ပြောင်းလဲမှုများ သိမ်းဆည်းရန်")}
            </button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        {!correctionSection ? (
          <SectionPicker
            id="section-correction-section"
            value={correctionSectionId}
            onChange={(value) => {
              void loadCorrectionRoster(value);
            }}
            sections={sections}
            required
            label={t("ဌာနခွဲ ရွေးပါ")}
            hint={t("ဒီစာမျက်နှာမှ ဌာနခွဲ ရွေးပါ")}
          />
        ) : (
          <div className="org-correction-stack">
            <section className="org-correction-section-card">
              <h3>{t("ရွေးချယ်ထားသော ဌာနခွဲ")}</h3>
              <DetailGrid
                rows={[
                  {
                    label: t("ဌာနခွဲ"),
                    value: `${correctionSection.code} — ${correctionSection.name}`,
                  },
                  {
                    label: t("ဌာန"),
                    value: departmentLabel(
                      correctionSectionDepartment ?? null,
                      correctionSection.department_id,
                    ),
                  },
                  {
                    label: t("အခြေအနေ"),
                    value: (
                      <ActiveBadge active={correctionSection.is_active} />
                    ),
                  },
                ]}
              />
            </section>

            {correctionLoading ? (
              <p className="cell-muted">
                {t('လက်ရှိ တာဝန်ခွဲဝေမှုများ တင်နေသည်…')}
              </p>
            ) : null}
            {correctionRosterError ? (
              <ErrorNotice
                error={correctionRosterError}
                onRetry={() => void loadCorrectionRoster(correctionSectionId)}
              />
            ) : null}

            {!correctionLoading && !correctionRosterError && correctionBaseline ? (
              <>
                <section className="org-correction-roster-card">
                  <div className="org-correction-heading">
                    <h3>{t("အဖွဲ့ဝင်များ")}</h3>
                    <span className="cell-muted">
                      {selectedCorrectionRows.length} {t("အဖွဲ့ဝင်များ")}
                    </span>
                  </div>
                  <p className="cell-muted">
                    {t("အဖွဲ့ဝင်များကို အမှန်ချက်ဖယ်ရန်၊ အရာရှိတစ်ဦးကို တာဝန်ခံအဖြစ် ရွေးရန်၊ အကြောင်းပြချက်ထည့်ပြီး သိမ်းဆည်းပါ။")}
                  </p>
                  {correctionSection.is_active ? (
                    <div className="org-correction-warnings">
                      {!hasCorrectionResponsible ? (
                        <p className="org-correction-warning">
                          {t("တာဝန်ခံ အရာရှိ သတ်မှတ်ထားခြင်း မရှိပါ")}
                        </p>
                      ) : null}
                      {!hasCorrectionStaff ? (
                        <p className="org-correction-warning">
                          {t("ဝန်ထမ်း အနည်းဆုံး တစ်ဦး လိုအပ်ပါသည်")}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {correctionRosterRows.length ? (
                    <div className="org-correction-member-table">
                      <div className="org-correction-member-head" aria-hidden="true">
                        <span>{t("ပါဝင်မှု")}</span>
                        <span>{t("အဖွဲ့ဝင်")}</span>
                        <span>{t("အခန်းကဏ္ဍ")}</span>
                        <span>{t("တာဝန်ခံ အရာရှိ")}</span>
                      </div>
                      <div className="org-correction-member-rows">
                        {correctionRosterRows.map((row) => {
                          const selected = correctionUserIds.includes(row.userId);
                          const canBeResponsible =
                            selected && row.roleCode === 'officer';
                          return (
                            <div
                              className={`org-correction-member-row${
                                selected ? '' : ' is-removed'
                              }`}
                              key={row.userId}
                            >
                              <label className="org-correction-member-check">
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  aria-label={`${t("ပါဝင်မှု")}: ${row.label}`}
                                  onChange={() =>
                                    toggleCorrectionUser(row.userId)
                                  }
                                />
                              </label>
                              <div className="org-correction-member-name">
                                <strong>{row.label}</strong>
                                {row.isCurrentMember ? (
                                  <Badge variant="neutral">
                                    {t('လက်ရှိ အဖွဲ့ဝင်')}
                                  </Badge>
                                ) : (
                                  <Badge variant="info">
                                    {t('အသစ်ထည့်ထားသူ')}
                                  </Badge>
                                )}
                                {row.isResponsibleOfficer ? (
                                  <Badge variant="warning">
                                    {t("လက်ရှိ တာဝန်ခံ အရာရှိ")}
                                  </Badge>
                                ) : null}
                              </div>
                              <span className="cell-muted">
                                {formatRoleLabel(row.roleCode)}
                              </span>
                              <div className="org-correction-ro-control">
                                {canBeResponsible ? (
                                  <label className="radio-row">
                                    <input
                                      type="radio"
                                      name="section-correction-responsible"
                                      checked={
                                        correctionResponsibleId ===
                                        String(row.userId)
                                      }
                                      aria-label={`${t("တာဝန်ခံ အရာရှိ")}: ${row.label}`}
                                      onChange={() =>
                                        setCorrectionResponsibleId(
                                          String(row.userId),
                                        )
                                      }
                                    />
                                    <span>{t("တာဝန်ခံ အရာရှိ")}</span>
                                  </label>
                                ) : (
                                  <span className="cell-muted">
                                    {t("မသက်ဆိုင်ပါ")}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="cell-muted">
                      {t('လက်ရှိ အဖွဲ့ဝင် မရှိပါ')}
                    </p>
                  )}
                </section>

                <section className="org-correction-add-card">
                  <h3>{t("အဖွဲ့ဝင် ထည့်ရန်")}</h3>
                  <Field
                    label={t("ရွေးချယ်နိုင်သော အသုံးပြုသူများ")}
                    htmlFor="section-correction-add-member"
                  >
                    <select
                      id="section-correction-add-member"
                      value={correctionAddUserId}
                      disabled={
                        correctionCandidateLoading ||
                        Boolean(correctionCandidateError) ||
                        !addableCorrectionCandidates.length
                      }
                      onChange={(event) => {
                        const candidate = addableCorrectionCandidates.find(
                          (entry) => String(entry.userId) === event.target.value,
                        );
                        if (candidate) {
                          addCorrectionMember(candidate);
                        }
                      }}
                    >
                      <option value="">
                        {t("အရာရှိ သို့မဟုတ် ဝန်ထမ်း ရွေးပါ")}
                      </option>
                      {addableCorrectionCandidates.map((candidate) => (
                        <option
                          value={String(candidate.userId)}
                          key={candidate.userId}
                        >
                          {correctionOptionLabel(candidate)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="cell-muted">
                    {t("ရွေးချယ်သော အသုံးပြုသူ အထက်စာရင်းသို့ ချက်ချင်း ထည့်ပါမည်။")}
                  </p>
                  {correctionCandidateLoading ? (
                    <p className="cell-muted">
                      {t('ခွင့်ပြုထားသော အဖွဲ့ဝင်များ တင်နေသည်…')}
                    </p>
                  ) : null}
                  {correctionCandidateError ? (
                    <ErrorNotice
                      error={correctionCandidateError}
                      onRetry={() => void loadCorrectionCandidates(correctionSectionId)}
                    />
                  ) : null}
                  {!correctionCandidateLoading &&
                  !correctionCandidateError &&
                  !addableCorrectionCandidates.length ? (
                    <p className="cell-muted">
                      {t("ထပ်မံထည့်ရန် ခွင့်ပြုထားသော အသုံးပြုသူ မရှိပါ")}
                    </p>
                  ) : null}
                </section>

                <Field
                  label={t("အကြောင်းပြချက်")}
                  htmlFor="section-correction-reason"
                  required
                >
                  <textarea
                    id="section-correction-reason"
                    value={correctionReason}
                    maxLength={500}
                    onChange={(event) => setCorrectionReason(event.target.value)}
                  />
                </Field>

                <div className="org-correction-diff-panel">
                  <strong>{t('ပြောင်းလဲမှု အကျဉ်း')}</strong>
                  {correctionDiffSummary()}
                </div>
              </>
            ) : null}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={correctionConfirmOpen}
        title={t('ဤပြင်ဆင်မှုကို အတည်ပြုပါသလား။')}
        message={
          <>
            <p>{t('ဖယ်ရှားမှုများနှင့် တာဝန်ခံ အရာရှိ ပြောင်းလဲမှုများကို မှတ်တမ်းတင်ပါမည်။')}</p>
            {correctionDiffSummary()}
          </>
        }
        confirmLabel={t('အတည်ပြုပြီး သိမ်းဆည်းရန်')}
        destructive
        busy={busy}
        onConfirm={() => {
          void performCorrection();
        }}
        onClose={() => setCorrectionConfirmOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(ending)}
        title={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု အသက်မဝင်စေရန်")}
        message={
          <>
            <p>
              {t("အသက်ဝင်သော ဌာနခွဲအတွက် ဆာဗာမှ နောက်ဆုံး အသက်ဝင်ဝန်ထမ်းကို ထားရှိပေးပြီး ဖယ်ရှားမီ အစားထိုး တာဝန်ခံအရာရှိ လိုအပ်ပါသည်။")}</p>
            <Field label={t("အကြောင်းပြချက်")} htmlFor="section-end-reason" required>
              <textarea
                id="section-end-reason"
                value={form.reason}
                maxLength={500}
                onChange={(event) =>
                  setForm((current) => ({ ...current, reason: event.target.value }))
                }
              />
            </Field>
            <ErrorNotice error={actionError} />
          </>
        }
        confirmLabel={t("အသက်မဝင်စေရန်")}
        destructive
        busy={busy}
        onConfirm={submitEnd}
        onClose={() => setEnding(null)}
      />

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု အသေးစိတ်")}
        wide
      >
        {detail ? (
          <>
            <ReadOnlyNotice />
            <DetailGrid
              rows={[
                { label: t("မှတ်တမ်း ID"), value: detail.id },
                { label: t("အသုံးပြုသူ"), value: userLabel(detail.user) },
                { label: t("လုံခြုံသော အသုံးပြုသူ အချက်အလက်"), value: userSubLabel(detail.user) },
                {
                  label: t("ဌာနခွဲ"),
                  value: sectionLabel(detail.section, detail.section_id),
                },
                {
                  label: t("ဌာန"),
                  value: detail.section?.department
                    ? `${detail.section.department.code} — ${detail.section.department.name}`
                    : t("ဌာန အချက်အလက် မရနိုင်ပါ"),
                },
                {
                  label: t("တာဝန်ခံ အရာရှိ"),
                  value: (
                    <BooleanBadge
                      value={detail.is_responsible_officer}
                      trueLabel={t("ဟုတ်ပါသည်")}
                      falseLabel={t("မဟုတ်ပါ")}
                    />
                  ),
                },
                { label: t("အခြေအနေ"), value: <ActiveBadge active={detail.is_active} /> },
                {
                  label: t("ရင်းမြစ်"),
                  value: <AssignmentSourceBadge source={detail.assignment_source} />,
                },
                { label: t("တာဝန်ပေးသူ"), value: userLabel(detail.assigner) },
                {
                  label: t("လုံခြုံသော တာဝန်ပေးသူ အချက်အလက်"),
                  value: userSubLabel(detail.assigner),
                },
                { label: t("ပြောင်းလဲရန် အကြောင်းပြချက်"), value: detail.change_reason },
                {
                  label: t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက်"),
                  value: detail.assignment_request_id ?? '—',
                },
                { label: t("စတင်"), value: formatUtcDateTime(detail.start_date) },
                {
                  label: t("ဆုံး"),
                  value: detail.end_date ? formatUtcDateTime(detail.end_date) : '—',
                },
                { label: t("ဖန်တီးသည့်အချိန်"), value: formatUtcDateTime(detail.created_at) },
                { label: t("ပြင်ဆင်သည့်အချိန်"), value: formatUtcDateTime(detail.updated_at) },
              ]}
            />
          </>
        ) : null}
      </Modal>
    </>
  );
}

function AlertBox({ children }: { children: React.ReactNode }) {
  return <ScopeNote>{children}</ScopeNote>;
}
