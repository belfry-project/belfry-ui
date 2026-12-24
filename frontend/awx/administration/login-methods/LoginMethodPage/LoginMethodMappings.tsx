import { ButtonVariant } from '@patternfly/react-core';
import { PencilAltIcon, PlusCircleIcon, TrashIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import {
  IPageAction,
  ITableColumn,
  PageActionSelection,
  PageActionType,
  PageLayout,
  PageTable,
  TextCell,
  compareStrings,
  usePageNavigate,
} from '../../../../../framework';
import { getItemKey, requestDelete } from '../../../../common/crud/Data';
import { awxAPI } from '../../../common/api/awx-utils';
import { useAwxBulkConfirmation } from '../../../common/useAwxBulkConfirmation';
import { useAwxView } from '../../../common/useAwxView';
import { Authenticator, AuthenticatorMap } from '../../../interfaces/Authenticator';
import { AwxRoute } from '../../../main/AwxRoutes';
import { useNameFilter } from '../useNameFilter';
import { describeGrant, describeTriggers } from '../mapFormModel';

function useMapColumns(authenticator: Authenticator, options?: { disableLinks?: boolean }) {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  return useMemo<ITableColumn<AuthenticatorMap>[]>(
    () => [
      {
        header: t('Order'),
        type: 'count',
        value: (map) => map.order,
        sort: 'order',
        defaultSort: true,
        defaultSortDirection: 'asc',
      },
      {
        header: t('Name'),
        cell: (map) => (
          <TextCell
            text={map.name}
            onClick={
              options?.disableLinks
                ? undefined
                : () =>
                    pageNavigate(AwxRoute.EditLoginMethodMap, {
                      params: { id: authenticator.id, mapId: map.id },
                    })
            }
          />
        ),
        sort: 'name',
        card: 'name',
        list: 'name',
      },
      {
        header: t('Gives'),
        cell: (map) => <TextCell text={describeGrant(map, t)} />,
        sort: 'map_type',
      },
      {
        header: t('For users who are'),
        cell: (map) => <TextCell text={describeTriggers(map.triggers, t)} />,
      },
      {
        header: t('Takes back'),
        cell: (map) => <TextCell text={map.revoke ? t('Yes') : t('No')} />,
      },
    ],
    [t, pageNavigate, authenticator.id, options?.disableLinks]
  );
}

export function LoginMethodMappings() {
  const { t } = useTranslation();
  const { authenticator } = useOutletContext<{ authenticator: Authenticator }>();
  const pageNavigate = usePageNavigate();
  const tableColumns = useMapColumns(authenticator);
  const confirmationColumns = useMapColumns(authenticator, { disableLinks: true });
  const toolbarFilters = useNameFilter();
  const view = useAwxView<AuthenticatorMap>({
    url: awxAPI`/authenticators/${authenticator.id.toString()}/authenticator_maps/`,
    toolbarFilters,
    tableColumns,
  });
  const bulkAction = useAwxBulkConfirmation<AuthenticatorMap>();

  const deleteMaps = (maps: AuthenticatorMap[]) =>
    bulkAction({
      title: t('Delete mappings', { count: maps.length }),
      confirmText: t('Yes, I confirm that I want to delete {{count}} mappings.', {
        count: maps.length,
      }),
      actionButtonText: t('Delete mappings', { count: maps.length }),
      items: [...maps].sort((l, r) => compareStrings(l.name, r.name)),
      keyFn: getItemKey,
      isDanger: true,
      confirmationColumns,
      actionColumns: confirmationColumns,
      onComplete: view.unselectItemsAndRefresh,
      actionFn: (map: AuthenticatorMap, signal) =>
        requestDelete(awxAPI`/authenticator_maps/${map.id.toString()}/`, signal),
    });

  const toolbarActions = useMemo<IPageAction<AuthenticatorMap>[]>(
    () => [
      {
        type: PageActionType.Button,
        selection: PageActionSelection.None,
        variant: ButtonVariant.primary,
        isPinned: true,
        icon: PlusCircleIcon,
        label: t('Create mapping'),
        onClick: () =>
          pageNavigate(AwxRoute.CreateLoginMethodMap, { params: { id: authenticator.id } }),
      },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Multiple,
        icon: TrashIcon,
        label: t('Delete mappings'),
        onClick: deleteMaps,
        isDanger: true,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, pageNavigate, authenticator.id]
  );
  const rowActions = useMemo<IPageAction<AuthenticatorMap>[]>(
    () => [
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: PencilAltIcon,
        isPinned: true,
        label: t('Edit mapping'),
        onClick: (map) =>
          pageNavigate(AwxRoute.EditLoginMethodMap, {
            params: { id: authenticator.id, mapId: map.id },
          }),
      },
      { type: PageActionType.Seperator },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: TrashIcon,
        label: t('Delete mapping'),
        onClick: (map) => deleteMaps([map]),
        isDanger: true,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, pageNavigate, authenticator.id]
  );

  return (
    <PageLayout>
      <PageTable<AuthenticatorMap>
        id="awx-login-method-maps-table"
        toolbarFilters={toolbarFilters}
        tableColumns={tableColumns}
        toolbarActions={toolbarActions}
        rowActions={rowActions}
        errorStateTitle={t('Error loading mappings')}
        emptyStateTitle={t('No mappings yet.')}
        emptyStateDescription={t(
          'Without mappings, users who log in with this login method get no access. Mappings give users access based on their groups or attributes at the identity provider, every time they log in.'
        )}
        emptyStateButtonIcon={<PlusCircleIcon />}
        emptyStateButtonText={t('Create mapping')}
        emptyStateButtonClick={() =>
          pageNavigate(AwxRoute.CreateLoginMethodMap, { params: { id: authenticator.id } })
        }
        {...view}
      />
    </PageLayout>
  );
}
