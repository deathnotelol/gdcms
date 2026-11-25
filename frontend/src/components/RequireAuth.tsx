import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';

export function RequireAuth({
  allowRoles,
}: {
  allowRoles?: readonly string[];
}) {
  const { session, hasRole } = useAuth();
  const location = useLocation();

  if (!session) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  if (allowRoles && allowRoles.length > 0 && !hasRole(...allowRoles)) {
    return (
      <Navigate
        to="/access-denied"
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  return <Outlet />;
}
