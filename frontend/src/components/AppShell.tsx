import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import {
  breadcrumbsForPath,
  formatRoleLabel,
  getNavigationForRole,
  NAV_GROUPS,
} from '../lib/navigation';
import { formatUtcDateTime } from '../lib/date';
import { COPY, ROLE_CONTEXT, t } from '../lib/i18n';
import { Breadcrumbs, Icon, type BreadcrumbItem } from './ui';

export function AppShell() {
  const { session, logout } = useAuth();
  const { locale, setLocale } = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const navItems = useMemo(
    () => getNavigationForRole(session?.user.roleCode),
    [session?.user.roleCode],
  );

  const currentItem = navItems.find(
    (item) => item.path === location.pathname,
  );

  const breadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
    const crumbs = breadcrumbsForPath(location.pathname);
    return crumbs.map((crumb, index) => ({
      label: crumb.label,
      to: index === crumbs.length - 1 ? undefined : crumb.to,
    }));
  }, [location.pathname]);

  useEffect(() => {
    setSidebarOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!session) {
    return null;
  }

  const { user } = session;
  const roleContext = ROLE_CONTEXT[user.roleCode];
  const restrictedRole =
    user.roleCode === 'system_administrator' ||
    user.roleCode === 'executive_officer';

  function handleLogout(): void {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label={COPY.closeNavigation}
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <aside
        id="app-sidebar"
        className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}
        aria-label={COPY.primaryNavigation}
      >
        <div className="sidebar-brand">
          <span className="sidebar-logo" aria-hidden="true">
            GD
          </span>
          <span className="sidebar-brand-text">
            <strong>{COPY.productName}</strong>
            <span>{COPY.documentControl}</span>
          </span>
        </div>

        <div className="sidebar-scroll">
          <p className="sidebar-section-title">{COPY.workspace}</p>
          <nav className="sidebar-nav" aria-label={COPY.primaryNavigation}>
            {NAV_GROUPS.map((group) => {
              const groupItems = navItems.filter(
                (item) => item.group === group.id,
              );
              if (groupItems.length === 0) {
                return null;
              }
              return (
                <div className="nav-group" key={group.id}>
                  <p className="nav-group-title">{group.label}</p>
                  {groupItems.map((item) => (
                    <NavLink
                      key={item.id}
                      to={item.path}
                      title={item.description}
                      className={({ isActive }) =>
                        `nav-item${isActive ? ' nav-item-active' : ''}`
                      }
                    >
                      <Icon name={item.icon} />
                      <span>{item.shortLabel}</span>
                    </NavLink>
                  ))}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-role">
            <span>{COPY.signedInAs}</span>
            <strong>{formatRoleLabel(user.roleCode)}</strong>
            {roleContext ? (
              <span className="sidebar-role-context" title={roleContext.note}>
                {restrictedRole
                  ? COPY.outsideRoutineOperations
                  : roleContext.title}
              </span>
            ) : null}
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="button button-ghost button-icon menu-toggle"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-controls="app-sidebar"
              aria-expanded={sidebarOpen}
              aria-label={COPY.toggleNavigation}
            >
              <Icon name="menu" />
            </button>
            <div className="topbar-context">
              <Breadcrumbs items={breadcrumbItems} />
              <span className="topbar-section">
                {currentItem?.label ?? COPY.productName}
              </span>
            </div>
          </div>

          <div className="topbar-right">
            <div
              className="lang-switch"
              role="group"
              aria-label={t('ဘာသာစကား')}
            >
              <button
                type="button"
                className={`lang-option${locale === 'en' ? ' lang-option-active' : ''}`}
                aria-pressed={locale === 'en'}
                onClick={() => setLocale('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-option${locale === 'mm' ? ' lang-option-active' : ''}`}
                aria-pressed={locale === 'mm'}
                onClick={() => setLocale('mm')}
              >
                MM
              </button>
            </div>
            <span
              className={`badge ${restrictedRole ? 'badge-warning' : 'badge-brand'} topbar-role`}
              title={roleContext?.note}
            >
              {formatRoleLabel(user.roleCode)}
            </span>
            <div className="user-menu">
              <button
                type="button"
                className="user-trigger"
                onClick={() => setUserMenuOpen((open) => !open)}
                aria-expanded={userMenuOpen}
                aria-label={COPY.openAccountMenu}
              >
                <span className="avatar" aria-hidden="true">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
                <span className="user-trigger-text">
                  <strong>{user.fullName}</strong>
                  <span>@{user.username}</span>
                </span>
                <Icon name="chevron" size={14} />
              </button>

              {userMenuOpen ? (
                <div className="user-dropdown">
                  <div className="user-dropdown-meta">
                    <strong>{user.fullName}</strong>
                    <span>
                      {user.email ?? COPY.noEmail}
                      <br />
                      {COPY.sessionExpires}{' '}
                      {formatUtcDateTime(session.expiresAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={handleLogout}
                  >
                    <Icon name="logout" size={16} />
                    {COPY.logout}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
