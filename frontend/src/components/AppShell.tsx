import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import {
  breadcrumbsForPath,
  formatRoleLabel,
  getNavigationForRole,
  getRouteLabelForPath,
  NAV_GROUPS,
  type NavGroupId,
} from '../lib/navigation';
import { formatUtcDateTime } from '../lib/date';
import {
  getCaseDetailLabelVersion,
  subscribeCaseDetailLabels,
} from '../lib/caseDetailTitle';
import { COPY, ROLE_CONTEXT, t } from '../lib/i18n';
import { Breadcrumbs, Icon, type BreadcrumbItem } from './ui';
import { apiRequest } from '../lib/api';

type NotificationItem = { id: number; event_type: string; title: string; message: string; target_path: string; is_read: boolean; created_at: string };
type NotificationList = { items: NotificationItem[]; unread_count: number };

export function AppShell() {
  const { session, logout } = useAuth();
  const { locale, setLocale } = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const detailLabelVersion = useSyncExternalStore(
    subscribeCaseDetailLabels,
    getCaseDetailLabelVersion,
    getCaseDetailLabelVersion,
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = window.localStorage.getItem('gdcms-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationList>({ items: [], unread_count: 0 });
  const [collapsedGroups, setCollapsedGroups] = useState<
    Set<NavGroupId>
  >(() => new Set());

  const navItems = useMemo(
    () => getNavigationForRole(session?.user.roleCode),
    [session?.user.roleCode],
  );

  const breadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
    const crumbs = breadcrumbsForPath(location.pathname);
    return crumbs.map((crumb, index) => ({
      label: crumb.label,
      to: index === crumbs.length - 1 ? undefined : crumb.to,
    }));
  }, [location.pathname, detailLabelVersion]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('gdcms-theme', theme);
  }, [theme]);

  useEffect(() => {
    setSidebarOpen(false);
    setUserMenuOpen(false);

    const activeGroup = navItems.find(
      (item) =>
        location.pathname === item.path ||
        location.pathname.startsWith(`${item.path}/`),
    )?.group;
    if (activeGroup) {
      setCollapsedGroups((current) => {
        if (!current.has(activeGroup)) {
          return current;
        }
        const next = new Set(current);
        next.delete(activeGroup);
        return next;
      });
    }
  }, [location.pathname, navItems]);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const result = await apiRequest<NotificationList>('/notifications');
        if (active) setNotifications(result);
      } catch {
        // Keep the workspace usable if notifications are temporarily unavailable.
      }
    };
    void loadNotifications();
    const timer = window.setInterval(loadNotifications, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session?.user.id, location.pathname]);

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

  function toggleNavGroup(groupId: NavGroupId): void {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }

  function handleNavGroupKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    groupId: NavGroupId,
  ): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (event.key === 'ArrowRight') {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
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
          <img
            className="sidebar-logo"
            src="/logo.jpg"
            alt=""
            aria-hidden="true"
          />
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
              const collapsed = collapsedGroups.has(group.id);
              const groupPanelId = `nav-group-${group.id}`;
              return (
                <div className="nav-group" key={group.id}>
                  <button
                    type="button"
                    className="nav-group-toggle"
                    aria-expanded={!collapsed}
                    aria-controls={groupPanelId}
                    aria-label={`${collapsed ? t('အုပ်စု ဖွင့်ရန်') : t('အုပ်စု ပိတ်ရန်')}: ${group.label}`}
                    onClick={() => toggleNavGroup(group.id)}
                    onKeyDown={(event) =>
                      handleNavGroupKeyDown(event, group.id)
                    }
                  >
                    <span className="nav-group-chevron" aria-hidden="true">
                      <Icon name="chevron" size={14} />
                    </span>
                    <span>{group.label}</span>
                  </button>
                  <div className="nav-group-items" id={groupPanelId} hidden={collapsed}>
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

      <div className="app-main" data-theme={theme}>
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
                {getRouteLabelForPath(location.pathname) ?? COPY.productName}
              </span>
            </div>
          </div>

          <div className="topbar-right">
            <div className="notification-menu">
              <button type="button" className="button button-ghost button-icon notification-trigger" aria-label={t('အသိပေးချက်များ')} aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}>
                <span aria-hidden="true">🔔</span>
                {notifications.unread_count > 0 ? <span className="notification-count">{notifications.unread_count > 99 ? '99+' : notifications.unread_count}</span> : null}
              </button>
              {notificationsOpen ? (
                <div className="notification-dropdown">
                  <div className="notification-dropdown-header">
                    <strong>{t('အသိပေးချက်များ')}</strong>
                    <button type="button" className="button button-ghost button-sm" disabled={notifications.unread_count === 0} onClick={async () => {
                      await apiRequest('/notifications/read-all', { method: 'PATCH' });
                      setNotifications((current) => ({ ...current, unread_count: 0, items: current.items.map((item) => ({ ...item, is_read: true })) }));
                    }}>{t('အားလုံးဖတ်ပြီး')}</button>
                  </div>
                  <div className="notification-list">
                    {notifications.items.length === 0 ? <p className="notification-empty">{t('အသိပေးချက် မရှိသေးပါ')}</p> : notifications.items.map((item) => (
                      <button key={item.id} type="button" className={`notification-item${item.is_read ? '' : ' notification-item-unread'}`} onClick={async () => {
                        if (!item.is_read) {
                          await apiRequest(`/notifications/${item.id}/read`, { method: 'PATCH' });
                          setNotifications((current) => ({ ...current, unread_count: Math.max(0, current.unread_count - 1), items: current.items.map((entry) => entry.id === item.id ? { ...entry, is_read: true } : entry) }));
                        }
                        setNotificationsOpen(false);
                        const target = item.target_path.startsWith('/') && !item.target_path.startsWith('//') ? item.target_path : '/dashboard';
                        navigate(target);
                      }}>
                        <span className="notification-item-title">{item.title}</span>
                        <span className="notification-item-message">{item.message}</span>
                        <span className="notification-item-date">{formatUtcDateTime(item.created_at)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="button button-ghost button-icon theme-toggle"
              onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}
              aria-label={theme === 'light' ? t('အမှောင် Theme သို့ ပြောင်းရန်') : t('အလင်း Theme သို့ ပြောင်းရန်')}
              aria-pressed={theme === 'dark'}
              title={theme === 'light' ? 'Dark theme' : 'Light theme'}
            >
              <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
            </button>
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
                    className="button button-secondary"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/profile');
                    }}
                  >
                    <Icon name="users" size={16} />
                    {t('ကျွန်ုပ်၏ ပရိုဖိုင်')}
                  </button>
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

        <main
          className={`app-content${
            location.pathname.startsWith('/organization')
              ? ' app-content-organization'
              : location.pathname.startsWith('/cases') ||
                  location.pathname.startsWith('/case-files')
                ? ' app-content-case'
                : ''
          }`}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
