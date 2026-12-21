import { apiRequest } from '../lib/api';
import type {
  CreateUserBody,
  ManagedUser,
  ProfileUser,
  RoleOption,
  UpdateProfileBody,
  UpdateUserBody,
  UserLifecycleBody,
} from '../types/users';

/**
 * All methods except `updateProfile` require the `system_administrator` role.
 * `updateProfile` is self-service and always uses the authenticated JWT user.
 */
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

  /** PATCH /api/users/me/profile — self-service, no user id in the request. */
  updateProfile(body: UpdateProfileBody): Promise<ProfileUser> {
    return apiRequest<ProfileUser>('/users/me/profile', {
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
