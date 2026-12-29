import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { configureApi, loginRequest } from '../lib/api';
import { COPY } from '../lib/i18n';
import {
  clearSession,
  createSession,
  readSession,
  writeSession,
} from '../lib/authStorage';
import type { AuthUser, Session } from '../types/auth';
import { useToast } from './ToastContext';

interface AuthContextValue {
  session: Session | null;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => void;
  /** Refresh locally stored profile fields without changing the token. */
  updateUser: (updates: Pick<AuthUser, 'fullName' | 'email' | 'position'>) => void;
  hasRole: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readSession());
  const sessionRef = useRef<Session | null>(session);
  sessionRef.current = session;
  const toast = useToast();

  // Configure the API client during render, before child effects run. Child
  // panels fetch scoped options on mount, so waiting for a parent useEffect
  // can let those first requests leave without the restored bearer token.
  configureApi({
    getToken: () => sessionRef.current?.accessToken ?? null,
    onUnauthorized: () => {
      if (!sessionRef.current) {
        return;
      }
      clearSession();
      sessionRef.current = null;
      setSession(null);
      toast.error(
        COPY.sessionEnded,
        COPY.sessionEndedMessage,
      );
    },
  });

  const login = useCallback(
    async (identifier: string, password: string) => {
      const response = await loginRequest(identifier, password);
      const nextSession = createSession(
        response.access_token,
        response.user,
      );
      writeSession(nextSession);
      sessionRef.current = nextSession;
      setSession(nextSession);
    },
    [],
  );

  const logout = useCallback(() => {
    clearSession();
    sessionRef.current = null;
    setSession(null);
    toast.info(COPY.signedOut, COPY.signedOutMessage);
  }, [toast]);

  const updateUser = useCallback(
    (updates: Pick<AuthUser, 'fullName' | 'email'>) => {
      const current = sessionRef.current;
      if (!current) {
        return;
      }
      const nextSession = createSession(current.accessToken, {
        ...current.user,
        ...updates,
      });
      writeSession(nextSession);
      sessionRef.current = nextSession;
      setSession(nextSession);
    },
    [],
  );

  const hasRole = useCallback(
    (...roles: string[]) => {
      const roleCode = sessionRef.current?.user.roleCode;
      return Boolean(roleCode && roles.includes(roleCode));
    },
    [],
  );

  const value = useMemo(
    () => ({
      session,
      isAuthenticated: Boolean(session),
      login,
      logout,
      updateUser,
      hasRole,
    }),
    [session, login, logout, updateUser, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
