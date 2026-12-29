/**
 * Frontend mirrors of the admin-only Users/Roles contract.
 *
 * The password field is intentionally absent. `GET /api/users` returns every
 * user minus `password`, with limited `department` and `role` relations.
 */

export interface UserRoleRef {
  id: number;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserDepartmentRef {
  id: number;
  name: string;
  code: string;
  isActive: boolean;
}

/** Safe user projection returned by `GET /api/users`. */
export interface ManagedUser {
  id: number;
  username: string;
  fullName: string;
  position: string | null;
  email: string | null;
  departmentId: number | null;
  roleId: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  department: UserDepartmentRef | null;
  role: UserRoleRef | null;
}

/** Safe nested user projection returned with `GET /api/roles`. */
export interface RoleUserRef {
  id: number;
  username: string;
  fullName: string;
  departmentId: number | null;
  isActive: boolean;
}

/** Active role option returned by `GET /api/roles`. */
export interface RoleOption {
  id: number;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  users?: RoleUserRef[];
}

export interface CreateUserBody {
  username: string;
  password: string;
  fullName: string;
  position?: string;
  email?: string;
  departmentId?: number;
  roleId: number;
  /** Optional initial operational Section assignment. */
  sectionId?: number;
  /** Only valid for an Officer; Staff receive ordinary membership. */
  isResponsibleOfficer?: boolean;
  reason: string;
}

export interface UpdateUserBody {
  username?: string;
  password?: string;
  fullName?: string;
  position?: string;
  email?: string | null;
  departmentId?: number | null;
  roleId?: number;
  reason: string;
}

export interface UserLifecycleBody {
  reason: string;
}

/** Safe projection returned by the self-service profile endpoint. */
export interface ProfileUser {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  position: string | null;
}

/** Self-service update; the authenticated user id is never sent by the client. */
export interface UpdateProfileBody {
  fullName?: string;
  position?: string;
  email?: string;
  password?: string;
}
