import { ButtonVariant } from '@patternfly/react-core';
import { DropdownPosition } from '@patternfly/react-core/deprecated';
import { PencilAltIcon, TrashIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  IPageAction,
  LoadingPage,
  PageActionSelection,
  PageActionType,
  PageActions,
  PageHeader,
  PageLayout,
  useGetPageUrl,
  usePageNavigate,
} from '../../../../../framework';
import { PageRoutedTabs } from '../../../../common/PageRoutedTabs';
import { useGetItem } from '../../../../common/crud/useGet';
import { useViewActivityStream } from '../../../access/common/useViewActivityStream';
import { AwxError } from '../../../common/AwxError';
import { awxAPI } from '../../../common/api/awx-utils';
import { Authenticator } from '../../../interfaces/Authenticator';
import { AwxRoute } from '../../../main/AwxRoutes';
import { useDeleteLoginMethods } from '../hooks/useDeleteLoginMethods';

export function LoginMethodPage() {
  const { t } = useTranslation();
  const params = useParams<{ id: string }>();
  const getPageUrl = useGetPageUrl();
  const pageNavigate = usePageNavigate();
  const activityStream = useViewActivityStream('authenticator');
  const {
    error,
    data: authenticator,
    refresh,
  } = useGetItem<Authenticator>(awxAPI`/authenticators`, params.id);
  const deleteLoginMethods = useDeleteLoginMethods((deleted) => {
    if (deleted.length > 0) pageNavigate(AwxRoute.LoginMethods);
  });

  const pageActions = useMemo<IPageAction<Authenticator>[]>(
    () => [
      ...activityStream,
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        variant: ButtonVariant.primary,
        isPinned: true,
        icon: PencilAltIcon,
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
    [activityStream, t, pageNavigate, deleteLoginMethods]
  );

  if (error) return <AwxError error={error} handleRefresh={refresh} />;
  if (!authenticator) return <LoadingPage breadcrumbs tabs />;

  return (
    <PageLayout>
      <PageHeader
        title={authenticator.name}
        breadcrumbs={[
          { label: t('Login methods'), to: getPageUrl(AwxRoute.LoginMethods) },
          { label: authenticator.name },
        ]}
        headerActions={
          <PageActions<Authenticator>
            actions={pageActions}
            position={DropdownPosition.right}
            selectedItem={authenticator}
          />
        }
      />
      <PageRoutedTabs
        backTab={{
          label: t('Back to Login methods'),
          page: AwxRoute.LoginMethods,
          persistentFilterKey: 'login-methods',
        }}
        tabs={[
          { label: t('Details'), page: AwxRoute.LoginMethodDetails },
          { label: t('Mappings'), page: AwxRoute.LoginMethodMappings },
        ]}
        params={{ id: authenticator.id }}
        componentParams={{ authenticator }}
      />
    </PageLayout>
  );
}
