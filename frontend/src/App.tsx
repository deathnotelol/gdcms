import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from './components/AppShell';
import { RequireAuth } from './components/RequireAuth';
import { useAuth } from './context/AuthContext';
import { rolesForPath } from './lib/navigation';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { ArchivePage } from './pages/archive/ArchivePage';
import { CasesPage } from './pages/cases/CasesPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentsPage } from './pages/documents/DocumentsPage';
import { LoginPage } from './pages/LoginPage';
import { OrganizationPage } from './pages/organization/OrganizationPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { RolesPage } from './pages/roles/RolesPage';
import { SubmissionsPage } from './pages/submissions/SubmissionsPage';
import { UsersPage } from './pages/users/UsersPage';

function GuestOnly({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  return session ? <Navigate to="/dashboard" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/access-denied" element={<AccessDeniedPage />} />

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/organization')} />
            }
          >
            <Route path="/organization" element={<OrganizationPage />} />
          </Route>

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/users')} />
            }
          >
            <Route path="/users" element={<UsersPage />} />
          </Route>

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/roles')} />
            }
          >
            <Route path="/roles" element={<RolesPage />} />
          </Route>

          <Route element={<RequireAuth allowRoles={rolesForPath('/cases')} />}>
            <Route path="/cases" element={<CasesPage />} />
          </Route>

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/documents')} />
            }
          >
            <Route path="/documents" element={<DocumentsPage />} />
          </Route>

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/archive')} />
            }
          >
            <Route path="/archive" element={<ArchivePage />} />
          </Route>

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/submissions')} />
            }
          >
            <Route path="/submissions" element={<SubmissionsPage />} />
          </Route>

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/security')} />
            }
          >
            <Route
              path="/security"
              element={<PlaceholderPage navId="security" />}
            />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
