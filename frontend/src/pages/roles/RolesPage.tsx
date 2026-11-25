import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  DetailGrid,
  PageSection,
  ReadOnlyNotice,
} from '../../components/organization/OrganizationBits';
import {
  Alert,
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorNotice,
  Field,
  FilterBar,
  Icon,
  Modal,
  PageHeader,
  Pagination,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/api';
import { formatUtcDateTime } from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import { formatRoleLabel } from '../../lib/navigation';
import { rolesApi } from '../../services/usersApi';
import type { PaginationMeta } from '../../types/api';
import type { RoleOption } from '../../types/users';
import { AccessDeniedPage } from '../AccessDeniedPage';

const PAGE_SIZE = 10;

export function RolesPage() {
  const { session } = useAuth();
  const isAdmin = session?.user.roleCode === 'system_administrator';

  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<RoleOption | null>(null);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    if (!isAdmin) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError(null);

    rolesApi
      .list(controller.signal)
      .then((rows) => {
        if (active) {
          setRoles(rows);
        }
      })
      .catch((caught: unknown) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setError(getErrorMessage(caught));
        setRoles([]);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isAdmin, reloadToken]);

  const filteredRoles = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) {
      return roles;
    }
    return roles.filter((role) =>
      [role.name, role.code, role.description ?? ''].some((value) =>
        value.toLowerCase().includes(needle),
      ),
    );
  }, [roles, search]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(filteredRoles.length / PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const pagedRoles = filteredRoles.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const pagination: PaginationMeta = {
    page,
    limit: PAGE_SIZE,
    total: filteredRoles.length,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };

  const columns: DataTableColumn<RoleOption>[] = [
    {
      key: 'role',
      header: t('အခန်းကဏ္ဍ'),
      render: (role) => (
        <div className="cell-stack">
          <strong>{formatRoleLabel(role.code)}</strong>
          <span className="cell-muted">{role.code}</span>
        </div>
      ),
    },
    {
      key: 'name',
      header: t('အမည်'),
      render: (role) => role.name,
    },
    {
      key: 'description',
      header: t('ဖော်ပြချက်'),
      render: (role) => (
        <span className="cell-clamp">{role.description ?? COPY.none}</span>
      ),
    },
    {
      key: 'users',
      header: t('အသုံးပြုသူ အရေအတွက်'),
      align: 'right',
      render: (role) => role.users?.length ?? 0,
    },
    {
      key: 'status',
      header: COPY.status,
      render: (role) => <StatusBadge status={role.isActive} />,
    },
    {
      key: 'created',
      header: t('ရက်စွဲ'),
      render: (role) => formatUtcDateTime(role.createdAt),
    },
    {
      key: 'actions',
      header: COPY.actions,
      align: 'right',
      render: (role) => (
        <div className="record-actions record-actions-right">
          <button
            type="button"
            className="button button-view button-small"
            onClick={() => setDetail(role)}
          >
            <Icon name="eye" size={15} />
            {COPY.view}
          </button>
        </div>
      ),
    },
  ];

  if (!isAdmin) {
    return <AccessDeniedPage />;
  }

  return (
    <>
      <PageHeader
        eyebrow={t('စီမံအုပ်ချုပ်ရေး မြင်ကွင်း')}
        title={t('အခန်းကဏ္ဍများ')}
        description={t('စနစ်တွင် သတ်မှတ်ထားသော အခန်းကဏ္ဍများနှင့် ၎င်းတို့ကို အသုံးပြုသူများ။')}
        actions={<StatusBadge status="active" />}
      />

      <PageSection
        title={t('အခန်းကဏ္ဍ စာရင်း')}
        subtitle={t('ဆာဗာမှ ပြန်လည်ပေးသော အသက်ဝင် Role များသာ ပြသပါသည်။')}
        actions={
          <button
            type="button"
            className="button button-secondary"
            onClick={reload}
            disabled={loading}
          >
            <Icon name="refresh" size={15} />
            {COPY.refresh}
          </button>
        }
      >
        <Alert variant="info" title={t('ဖတ်ရှုရုံသာ မူလအချက်အလက်')}>
          {t('ဆာဗာတွင် Role ဖန်တီးခြင်းနှင့် ပြင်ဆင်ခြင်း မပါဝင်သေးပါ။ ဤမျက်နှာသည် မူလ Role ဒေတာကိုသာ ပြသပါသည်။')}
        </Alert>

        <FilterBar
          actions={
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setSearch('')}
              disabled={!search}
            >
              {t('စစ်ထုတ်မှုများ ရှင်းလင်းပါ')}
            </button>
          }
        >
          <Field label={t('ရှာဖွေရန်')} htmlFor="role-search" hint={t('အမည် သို့မဟုတ် ကုဒ်')}>
            <input
              id="role-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('အခန်းကဏ္ဍ ရှာဖွေရန်')}
            />
          </Field>
        </FilterBar>

        <ErrorNotice error={error} onRetry={reload} />

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={pagedRoles}
              rowKey={(role) => role.id}
              emptyTitle={t('အခန်းကဏ္ဍ မတွေ့ပါ')}
              emptyDescription={t('ရှာဖွေမှုနှင့် ကိုက်ညီသော အခန်းကဏ္ဍ မရှိပါ။')}
            />
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </PageSection>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `${formatRoleLabel(detail.code)} — ${detail.code}` : t('အခန်းကဏ္ဍ အသေးစိတ်')}
        wide
      >
        {detail ? (
          <>
            <ReadOnlyNotice />
            <DetailGrid
              rows={[
                { label: t('အမည်'), value: detail.name },
                { label: t('ကုဒ်'), value: detail.code },
                { label: t('ဖော်ပြချက်'), value: detail.description ?? COPY.none },
                { label: COPY.status, value: <StatusBadge status={detail.isActive} /> },
                { label: t('ဖန်တီးသည့်အချိန်'), value: formatUtcDateTime(detail.createdAt) },
                { label: t('ပြင်ဆင်သည့်အချိန်'), value: formatUtcDateTime(detail.updatedAt) },
              ]}
            />
            <h3 className="subheading">{t('အသုံးပြုသူ အချက်အလက်')}</h3>
            {detail.users?.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('အမည်')}</th>
                      <th>{t('အသုံးပြုသူအမည်')}</th>
                      <th>{t('ဌာန ID')}</th>
                      <th>{COPY.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.users.map((user) => (
                      <tr key={user.id}>
                        <td>{user.fullName}</td>
                        <td>@{user.username}</td>
                        <td>{user.departmentId ?? COPY.none}</td>
                        <td><StatusBadge status={user.isActive} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title={t('အသုံးပြုသူ မတွေ့ပါ')}
                description={t('ဤအခန်းကဏ္ဍတွင် အသုံးပြုသူ မရှိသေးပါ။')}
              />
            )}
          </>
        ) : null}
      </Modal>
    </>
  );
}
