import { apiRequest } from '../lib/api';
import type { PaginatedResponse, QueryParams } from '../types/api';
import type {
  AdministrativeCorrectionCandidatesResponse,
  AdministrativeCorrectionRosterResponse,
  AdministrativeSectionCorrectionBody,
  AssignmentScopeQuery,
  AssignDepartmentBody,
  AssistantSecretaryMapping,
  CreateAssignmentRequestBody,
  CreateDepartmentBody,
  CreateMappingBody,
  CreateSectionBody,
  DecisionBody,
  Department,
  DepartmentStatusBody,
  EndMappingBody,
  HistoryQuery,
  InitialSectionAssignmentBody,
  MappingScopeQuery,
  ReasonBody,
  ReassignMappingBody,
  RequestHistoryQuery,
  RequestScopeQuery,
  Section,
  SectionStatusBody,
  TransferDepartmentBody,
  UpdateDepartmentBody,
  UpdateSectionBody,
  UserDepartmentAssignment,
  UserSectionAssignment,
  AssignmentRequest,
  AssignmentRequestEvidence,
} from '../types/organization';

function compact(query: QueryParams): QueryParams {
  const result: QueryParams = {};
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      result[key] = value;
    }
  }
  return result;
}

function historyParams(query: HistoryQuery): QueryParams {
  return compact({
    from_date: query.from_date,
    to_date: query.to_date,
    page: query.page,
    limit: query.limit,
  });
}

export const departmentsApi = {
  /** GET /api/departments — administrator only. */
  list(
    signal?: AbortSignal,
    includeInactive = false,
  ): Promise<Department[]> {
    return apiRequest<Department[]>('/departments', {
      query: includeInactive ? compact({ include_inactive: true }) : undefined,
      signal,
    });
  },

  /** GET /api/departments/:id — administrator only. */
  get(id: number, signal?: AbortSignal): Promise<Department> {
    return apiRequest<Department>(`/departments/${id}`, { signal });
  },

  create(body: CreateDepartmentBody): Promise<Department> {
    return apiRequest<Department>('/departments', { method: 'POST', body });
  },

  update(id: number, body: UpdateDepartmentBody): Promise<Department> {
    return apiRequest<Department>(`/departments/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  activate(id: number, body: DepartmentStatusBody): Promise<Department> {
    return apiRequest<Department>(`/departments/${id}/activate`, {
      method: 'PATCH',
      body,
    });
  },

  deactivate(id: number, body: DepartmentStatusBody): Promise<Department> {
    return apiRequest<Department>(`/departments/${id}/deactivate`, {
      method: 'PATCH',
      body,
    });
  },
};

export const sectionsApi = {
  /** GET /api/sections — administrator only. */
  list(departmentId?: number, signal?: AbortSignal): Promise<Section[]> {
    return apiRequest<Section[]>('/sections', {
      query: departmentId ? compact({ department_id: departmentId }) : undefined,
      signal,
    });
  },

  /** GET /api/sections/:id — administrator only. */
  get(id: number, signal?: AbortSignal): Promise<Section> {
    return apiRequest<Section>(`/sections/${id}`, { signal });
  },

  create(body: CreateSectionBody): Promise<Section> {
    return apiRequest<Section>('/sections', { method: 'POST', body });
  },

  update(id: number, body: UpdateSectionBody): Promise<Section> {
    return apiRequest<Section>(`/sections/${id}`, { method: 'PATCH', body });
  },

  activate(id: number, body: SectionStatusBody): Promise<Section> {
    return apiRequest<Section>(`/sections/${id}/activate`, {
      method: 'PATCH',
      body,
    });
  },

  deactivate(id: number, body: SectionStatusBody): Promise<Section> {
    return apiRequest<Section>(`/sections/${id}/deactivate`, {
      method: 'PATCH',
      body,
    });
  },
};

export const userDepartmentAssignmentsApi = {
  list(
    query: AssignmentScopeQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<UserDepartmentAssignment>> {
    return apiRequest<PaginatedResponse<UserDepartmentAssignment>>(
      '/user-department-assignments',
      {
        query: compact({
          ...historyParams(query),
          user_id: query.user_id,
          department_id: query.department_id,
        }),
        signal,
      },
    );
  },

  mine(
    query: HistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<UserDepartmentAssignment>> {
    return apiRequest<PaginatedResponse<UserDepartmentAssignment>>(
      '/user-department-assignments/me',
      { query: historyParams(query), signal },
    );
  },

  get(
    id: number,
    query: AssignmentScopeQuery,
    signal?: AbortSignal,
  ): Promise<UserDepartmentAssignment> {
    return apiRequest<UserDepartmentAssignment>(
      `/user-department-assignments/${id}`,
      {
        query: compact({
          ...historyParams(query),
          user_id: query.user_id,
          department_id: query.department_id,
        }),
        signal,
      },
    );
  },

  mineById(id: number, signal?: AbortSignal): Promise<UserDepartmentAssignment> {
    return apiRequest<UserDepartmentAssignment>(
      `/user-department-assignments/me/${id}`,
      { signal },
    );
  },

  assign(body: AssignDepartmentBody): Promise<UserDepartmentAssignment> {
    return apiRequest<UserDepartmentAssignment>('/user-department-assignments', {
      method: 'POST',
      body,
    });
  },

  transfer(body: TransferDepartmentBody): Promise<UserDepartmentAssignment> {
    return apiRequest<UserDepartmentAssignment>(
      '/user-department-assignments/transfer',
      { method: 'POST', body },
    );
  },

  end(id: number, body: ReasonBody): Promise<UserDepartmentAssignment> {
    return apiRequest<UserDepartmentAssignment>(
      `/user-department-assignments/${id}/end`,
      { method: 'PATCH', body },
    );
  },
};

export const userSectionAssignmentsApi = {
  list(
    query: AssignmentScopeQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<UserSectionAssignment>> {
    return apiRequest<PaginatedResponse<UserSectionAssignment>>(
      '/user-section-assignments',
      {
        query: compact({
          ...historyParams(query),
          user_id: query.user_id,
          department_id: query.department_id,
          section_id: query.section_id,
        }),
        signal,
      },
    );
  },

  mine(
    query: HistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<UserSectionAssignment>> {
    return apiRequest<PaginatedResponse<UserSectionAssignment>>(
      '/user-section-assignments/me',
      { query: historyParams(query), signal },
    );
  },

  get(
    id: number,
    query: AssignmentScopeQuery,
    signal?: AbortSignal,
  ): Promise<UserSectionAssignment> {
    return apiRequest<UserSectionAssignment>(`/user-section-assignments/${id}`, {
      query: compact({
        ...historyParams(query),
        user_id: query.user_id,
        department_id: query.department_id,
        section_id: query.section_id,
      }),
      signal,
    });
  },

  mineById(id: number, signal?: AbortSignal): Promise<UserSectionAssignment> {
    return apiRequest<UserSectionAssignment>(`/user-section-assignments/me/${id}`, {
      signal,
    });
  },

  initialSetup(
    body: InitialSectionAssignmentBody,
  ): Promise<UserSectionAssignment> {
    return apiRequest<UserSectionAssignment>(
      '/user-section-assignments/initial-setup',
      { method: 'POST', body },
    );
  },

  deactivate(id: number, body: ReasonBody): Promise<UserSectionAssignment> {
    return apiRequest<UserSectionAssignment>(
      `/user-section-assignments/${id}/deactivate`,
      { method: 'PATCH', body },
    );
  },

  /**
   * GET /api/user-section-assignments/administrative-correction/roster
   * Admin-only active roster for a selected Section.
   */
  administrativeRoster(
    sectionId: number,
    signal?: AbortSignal,
  ): Promise<AdministrativeCorrectionRosterResponse> {
    return apiRequest<AdministrativeCorrectionRosterResponse>(
      '/user-section-assignments/administrative-correction/roster',
      { query: compact({ section_id: sectionId }), signal },
    );
  },

  /**
   * GET /api/user-section-assignments/administrative-correction/candidates
   * Admin-only eligible same-Department users, including existing members.
   */
  administrativeCandidates(
    sectionId: number,
    search: string,
    signal?: AbortSignal,
  ): Promise<AdministrativeCorrectionCandidatesResponse> {
    return apiRequest<AdministrativeCorrectionCandidatesResponse>(
      '/user-section-assignments/administrative-correction/candidates',
      {
        query: compact({ section_id: sectionId, query: search.trim() }),
        signal,
      },
    );
  },

  /** POST /api/user-section-assignments/administrative-correction (Admin only). */
  administrativeCorrection(
    body: AdministrativeSectionCorrectionBody,
  ): Promise<UserSectionAssignment[]> {
    return apiRequest<UserSectionAssignment[]>(
      '/user-section-assignments/administrative-correction',
      { method: 'POST', body },
    );
  },
};

export const assistantSecretaryMappingsApi = {
  list(
    query: MappingScopeQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<AssistantSecretaryMapping>> {
    return apiRequest<PaginatedResponse<AssistantSecretaryMapping>>(
      '/assistant-secretary-mappings',
      {
        query: compact({
          ...historyParams(query),
          user_id: query.user_id,
          department_id: query.department_id,
        }),
        signal,
      },
    );
  },

  mine(
    query: HistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<AssistantSecretaryMapping>> {
    return apiRequest<PaginatedResponse<AssistantSecretaryMapping>>(
      '/assistant-secretary-mappings/me',
      { query: historyParams(query), signal },
    );
  },

  get(
    id: number,
    query: MappingScopeQuery,
    signal?: AbortSignal,
  ): Promise<AssistantSecretaryMapping> {
    return apiRequest<AssistantSecretaryMapping>(
      `/assistant-secretary-mappings/${id}`,
      {
        query: compact({
          ...historyParams(query),
          user_id: query.user_id,
          department_id: query.department_id,
        }),
        signal,
      },
    );
  },

  mineById(id: number, signal?: AbortSignal): Promise<AssistantSecretaryMapping> {
    return apiRequest<AssistantSecretaryMapping>(
      `/assistant-secretary-mappings/me/${id}`,
      { signal },
    );
  },

  create(body: CreateMappingBody): Promise<AssistantSecretaryMapping> {
    return apiRequest<AssistantSecretaryMapping>('/assistant-secretary-mappings', {
      method: 'POST',
      body,
    });
  },

  reassign(body: ReassignMappingBody): Promise<AssistantSecretaryMapping> {
    return apiRequest<AssistantSecretaryMapping>(
      '/assistant-secretary-mappings/reassign',
      { method: 'POST', body },
    );
  },

  end(id: number, body: EndMappingBody): Promise<AssistantSecretaryMapping> {
    return apiRequest<AssistantSecretaryMapping>(
      `/assistant-secretary-mappings/${id}/end`,
      { method: 'PATCH', body },
    );
  },
};

export const assignmentRequestsApi = {
  create(body: CreateAssignmentRequestBody): Promise<AssignmentRequest> {
    return apiRequest<AssignmentRequest>('/assignment-requests', {
      method: 'POST',
      body,
    });
  },

  list(
    query: RequestScopeQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<AssignmentRequest>> {
    return apiRequest<PaginatedResponse<AssignmentRequest>>(
      '/assignment-requests',
      {
        query: compact({
          ...historyParams(query),
          status: query.status,
          request_type: query.request_type,
          action: query.action,
          user_id: query.user_id,
          requester_id: query.requester_id,
          department_id: query.department_id,
          section_id: query.section_id,
        }),
        signal,
      },
    );
  },

  mine(
    query: RequestHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<AssignmentRequest>> {
    return apiRequest<PaginatedResponse<AssignmentRequest>>(
      '/assignment-requests/me',
      {
        query: compact({
          ...historyParams(query),
          status: query.status,
          request_type: query.request_type,
          action: query.action,
        }),
        signal,
      },
    );
  },

  get(
    id: number,
    query: RequestScopeQuery,
    signal?: AbortSignal,
  ): Promise<AssignmentRequest> {
    return apiRequest<AssignmentRequest>(`/assignment-requests/${id}`, {
      query: compact({
        ...historyParams(query),
        status: query.status,
        request_type: query.request_type,
        action: query.action,
        user_id: query.user_id,
        requester_id: query.requester_id,
        department_id: query.department_id,
        section_id: query.section_id,
      }),
      signal,
    });
  },

  mineById(id: number, signal?: AbortSignal): Promise<AssignmentRequest> {
    return apiRequest<AssignmentRequest>(`/assignment-requests/me/${id}`, {
      signal,
    });
  },

  /**
   * GET /api/assignment-requests/:id/evidence
   * Restricted by the backend to the System Administrator and the relevant
   * Department Assistant Secretary. Never derive evidence from list responses.
   */
  evidence(id: number, signal?: AbortSignal): Promise<AssignmentRequestEvidence> {
    return apiRequest<AssignmentRequestEvidence>(
      `/assignment-requests/${id}/evidence`,
      { signal },
    );
  },

  approve(id: number, body: DecisionBody): Promise<AssignmentRequest> {
    return apiRequest<AssignmentRequest>(`/assignment-requests/${id}/approve`, {
      method: 'PATCH',
      body,
    });
  },

  reject(id: number, body: DecisionBody): Promise<AssignmentRequest> {
    return apiRequest<AssignmentRequest>(`/assignment-requests/${id}/reject`, {
      method: 'PATCH',
      body,
    });
  },

  cancel(id: number, body: DecisionBody): Promise<AssignmentRequest> {
    return apiRequest<AssignmentRequest>(`/assignment-requests/${id}/cancel`, {
      method: 'PATCH',
      body,
    });
  },
};
