import { apiRequest } from '../lib/api';
import type {
  CreateUserBody,
  ManagedUser,
  RoleOption,
  UpdateUserBody,
  UserLifecycleBody,
} from '../types/users';

/** All endpoints here require the `system_administrator` role on the server. */
export const usersApi = {
  /** GET /api/users — unpaginated safe projection. */
  list(signal?: AbortSignal): Promise<ManagedUser[]> {
    return apiRequest<ManagedUser[]>('/users', { signal });
  },

  create(body: CreateUserBody): Promise<ManagedUser> {
    return apiRequest<ManagedUser>('/users', { method: 'POST', body });
  },

  update(id: number, body: UpdateUserBody): Promise<ManagedUser> {
    return apiRequest<ManagedUser>(`/users/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  activate(id: number, body: UserLifecycleBody): Promise<ManagedUser> {
    return apiRequest<ManagedUser>(`/users/${id}/activate`, {
      method: 'PATCH',
      body,
    });
  },

  deactivate(id: number, body: UserLifecycleBody): Promise<ManagedUser> {
    return apiRequest<ManagedUser>(`/users/${id}/deactivate`, {
      method: 'PATCH',
      body,
    });
  },
};

export const rolesApi = {
  /** GET /api/roles — active roles only, administrator only. */
  list(signal?: AbortSignal): Promise<RoleOption[]> {
    return apiRequest<RoleOption[]>('/roles', { signal });
  },
};
