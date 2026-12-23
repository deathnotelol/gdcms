import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from './components/AppShell';
import { RequireAuth } from './components/RequireAuth';
import { useAuth } from './context/AuthContext';
import {
  getLandingPathForRole,
  ORGANIZATION_SECTION_ROLE_CODES,
  rolesForPath,
} from './lib/navigation';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { ArchivePage } from './pages/archive/ArchivePage';
import { AssignmentRequestsPage } from './pages/organization/AssignmentRequestsPage';
import { AssistantSecretaryMappingsPage } from './pages/organization/AssistantSecretaryMappingsPage';
import { CaseDetailPage } from './pages/cases/CaseDetailPage';
import { CaseFilesPage } from './pages/cases/CaseFilesPage';
import { CaseFileDetailPage } from './pages/cases/CaseFileDetailPage';
import { CasesPage } from './pages/cases/CasesPage';
import { CaseTypesPage } from './pages/cases/CaseTypesPage';
import { DashboardPage } from './pages/DashboardPage';
import { DepartmentAssignmentsPage } from './pages/organization/DepartmentAssignmentsPage';
import { DepartmentsSectionsPage } from './pages/organization/DepartmentsSectionsPage';
import { DocumentsPage } from './pages/documents/DocumentsPage';
import { IncomingLettersPage } from './pages/documents/IncomingLettersPage';
import { LoginPage } from './pages/LoginPage';
import { OrganizationPage } from './pages/organization/OrganizationPage';
import { ProfilePage } from './pages/ProfilePage';
import { SectionAssignmentsPage } from './pages/organization/SectionAssignmentsPage';
import { RolesPage } from './pages/roles/RolesPage';
import { SecurityPage } from './pages/security/SecurityPage';
import { SubmissionsPage } from './pages/submissions/SubmissionsPage';
import { UsersPage } from './pages/users/UsersPage';

function GuestOnly({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  return session ? (
    <Navigate to={getLandingPathForRole(session.user.roleCode)} replace />
  ) : (
    children
  );
}

function RoleLandingRedirect() {
  const { session } = useAuth();
  return (
    <Navigate
      to={getLandingPathForRole(session?.user.roleCode)}
      replace
    />
  );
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
          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/dashboard')} />
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/access-denied" element={<AccessDeniedPage />} />

          <Route
            element={
              <RequireAuth allowRoles={rolesForPath('/organization')} />
            }
          >
            <Route path="/organization" element={<OrganizationPage />} />
            <Route
              path="/organization/department-assignments"
              element={<DepartmentAssignmentsPage />}
            />
            <Route
              path="/organization/section-assignments"
              element={<SectionAssignmentsPage />}
            />
            <Route
              path="/organization/assistant-secretary-mappings"
              element={<AssistantSecretaryMappingsPage />}
            />
            <Route
              path="/organization/assignment-requests"
              element={<AssignmentRequestsPage />}
            />
            <Route
              element={
                <RequireAuth allowRoles={ORGANIZATION_SECTION_ROLE_CODES} />
              }
            >
              <Route
                path="/organization/departments-sections"
                element={<DepartmentsSectionsPage />}
              />
            </Route>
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
            <Route path="/cases/:caseId" element={<CaseDetailPage />} />
          </Route>

          <Route
            element={<RequireAuth allowRoles={rolesForPath('/case-files')} />}
          >
            <Route path="/case-files" element={<CaseFilesPage />} />
            <Route path="/case-files/:fileId" element={<CaseFileDetailPage />} />
          </Route>

          <Route
            element={<RequireAuth allowRoles={rolesForPath('/case-types')} />}
          >
            <Route path="/case-types" element={<CaseTypesPage />} />
          </Route>

          <Route
            element={<RequireAuth allowRoles={rolesForPath('/incoming-letters')} />}
          >
            <Route path="/incoming-letters" element={<IncomingLettersPage />} />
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
              element={<SecurityPage />}
            />
          </Route>

          <Route path="*" element={<RoleLandingRedirect />} />
        </Route>
      </Route>
    </Routes>
  );
}
