/** Shape returned by POST /api/auth/login (backend/src/auth/auth.service.ts). */
export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  position?: string | null;
  email: string | null;
  departmentId: number | null;
  roleId: number | null;
  roleCode: string;
}

export interface LoginResponse {
  access_token: string;
  user: AuthUser;
}

export interface Session {
  accessToken: string;
  user: AuthUser;
  /** Epoch milliseconds decoded from the JWT `exp` claim, when present. */
  expiresAt: number | null;
}
