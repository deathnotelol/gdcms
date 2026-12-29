import {
  SafeStep6CaseFileSummaryDto,
  SafeStep6CaseSummaryDto,
  SafeStep6DepartmentDto,
  SafeStep6SectionDto,
  SafeStep6UserDto,
} from './dto/step6-shared-response.dto/step6-shared-response.dto';

/** Explicit user projection; untrusted entities cannot leak extra fields. */
export function toSafeStep6User(user: any): SafeStep6UserDto | null {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    position: user.position ?? null,
    email: user.email ?? null;
    departmentId: user.departmentId ?? null,
    departmentName: user.auditDepartmentName ?? user.department?.name ?? null,
    sectionName: user.auditSectionName ?? null,
    roleCode: user.role?.code ?? null,
  };
}

export function toSafeStep6Department(
  department: any,
): SafeStep6DepartmentDto | null {
  if (!department) {
    return null;
  }

  return {
    id: department.id,
    name: department.name,
    code: department.code,
    unitType: department.unitType,
    isActive: department.isActive,
  };
}

export function toSafeStep6Section(section: any): SafeStep6SectionDto | null {
  if (!section) {
    return null;
  }

  return {
    id: section.id,
    department_id: section.department_id,
    name: section.name,
    code: section.code,
    is_active: section.is_active,
  };
}

export function toSafeStep6CaseSummary(value: any): SafeStep6CaseSummaryDto | null {
  if (!value) {
    return null;
  }

  return {
    id: value.id,
    case_number: value.case_number,
    title: value.title,
    status: value.status,
    priority: value.priority,
    department_id: value.department_id,
    section_id: value.section_id ?? null,
  };
}

export function toSafeStep6CaseFileSummary(
  value: any,
): SafeStep6CaseFileSummaryDto | null {
  if (!value) {
    return null;
  }

  return {
    id: value.id,
    case_id: value.case_id,
    file_number: value.file_number ?? value.file_reference ?? null,
    file_reference: value.file_reference,
    file_name: value.file_name,
    status: value.status,
  };
}
