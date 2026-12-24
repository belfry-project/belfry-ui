import { ButtonVariant } from '@patternfly/react-core';
import { PencilAltIcon, PlusCircleIcon, TrashIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IPageAction,
  PageActionSelection,
  PageActionType,
  PageHeader,
  PageLayout,
  PageTable,
  usePageNavigate,
} from '../../../../framework';
import { awxAPI } from '../../common/api/awx-utils';
import { ActivityStreamIcon } from '../../common/ActivityStreamIcon';
import { useAwxView } from '../../common/useAwxView';
import { Authenticator } from '../../interfaces/Authenticator';
import { AwxRoute } from '../../main/AwxRoutes';
import { useNameFilter } from './useNameFilter';
import { useDeleteLoginMethods } from './hooks/useDeleteLoginMethods';
import { useLoginMethodsColumns } from './hooks/useLoginMethodsColumns';

export function LoginMethods() {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const tableColumns = useLoginMethodsColumns();
  const toolbarFilters = useNameFilter();
  const view = useAwxView<Authenticator>({
    url: awxAPI`/authenticators/`,
    toolbarFilters,
    tableColumns,
  });
  const deleteLoginMethods = useDeleteLoginMethods(view.unselectItemsAndRefresh);

  const toolbarActions = useMemo<IPageAction<Authenticator>[]>(
    () => [
      {
        type: PageActionType.Button,
        selection: PageActionSelection.None,
        variant: ButtonVariant.primary,
        isPinned: true,
        icon: PlusCircleIcon,
        label: t('Create login method'),
        onClick: () => pageNavigate(AwxRoute.CreateLoginMethod),
      },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Multiple,
        icon: TrashIcon,
        label: t('Delete login methods'),
        onClick: deleteLoginMethods,
        isDanger: true,
      },
    ],
    [t, pageNavigate, deleteLoginMethods]
  );

  const rowActions = useMemo<IPageAction<Authenticator>[]>(
    () => [
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: PencilAltIcon,
        isPinned: true,
        label: t('Edit login method'),
        onClick: (item) => pageNavigate(AwxRoute.EditLoginMethod, { params: { id: item.id } }),
      },
      { type: PageActionType.Seperator },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: TrashIcon,
        label: t('Delete login method'),
        onClick: (item) => deleteLoginMethods([item]),
        isDanger: true,
      },
    ],
    [t, pageNavigate, deleteLoginMethods]
  );

  return (
    <PageLayout>
      <PageHeader
        title={t('Login methods')}
        description={t(
          'Let users log in with an identity provider such as Okta or Microsoft Entra ID. Local users with a password can always log in.'
        )}
        headerActions={<ActivityStreamIcon type="authenticator" />}
      />
      <PageTable<Authenticator>
        id="awx-login-methods-table"
        toolbarFilters={toolbarFilters}
        tableColumns={tableColumns}
        toolbarActions={toolbarActions}
        rowActions={rowActions}
        errorStateTitle={t('Error loading login methods')}
        emptyStateTitle={t('No login methods yet.')}
        emptyStateDescription={t(
          'Users log in with a local username and password. Create a login method to let them use Okta, Microsoft Entra ID or another identity provider.'
        )}
        emptyStateButtonIcon={<PlusCircleIcon />}
        emptyStateButtonText={t('Create login method')}
        emptyStateButtonClick={() => pageNavigate(AwxRoute.CreateLoginMethod)}
        {...view}
      />
    </PageLayout>
  );
}
