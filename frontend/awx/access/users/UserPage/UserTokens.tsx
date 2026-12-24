import { Alert, ButtonVariant } from '@patternfly/react-core';
import { PlusCircleIcon, TrashIcon } from '@patternfly/react-icons';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  IPageAction,
  LoadingPage,
  PageActionSelection,
  PageActionType,
  PageLayout,
  PageTable,
  useGetPageUrl,
  usePageNavigate,
} from '../../../../../framework';
import { awxAPI } from '../../../common/api/awx-utils';
import { useAwxActiveUser } from '../../../common/useAwxActiveUser';
import { useAwxView } from '../../../common/useAwxView';
import { Token } from '../../../interfaces/Token';
import { AwxUser } from '../../../interfaces/User';
import { AwxRoute } from '../../../main/AwxRoutes';
import { useDeleteUserTokens } from '../hooks/useDeleteUserTokens';
import { useUserTokensColumns } from '../hooks/useUserTokensColumns';
import { useUserTokensFilters } from '../hooks/useUserTokensFilters';

/**
 * The API tokens of a user. Everybody sees and manages the own tokens. Superusers also see the tokens of other users
 * and can revoke them, but can not create tokens for somebody else.
 */
export function UserTokens(props: { id?: string; createTokenRoute?: string }) {
  const params = useParams<{ id: string }>();
  const userId = props.id || params.id;
  const { activeAwxUser } = useAwxActiveUser();
  const pageNavigate = usePageNavigate();
  const isOwn = activeAwxUser?.id.toString() === userId;
  const mayView = isOwn || activeAwxUser?.is_superuser === true;

  useEffect(() => {
    if (activeAwxUser !== undefined && !mayView) {
      // back to the details of the user
      pageNavigate(AwxRoute.UserDetails, { params: { id: userId } });
    }
  }, [activeAwxUser, mayView, userId, pageNavigate]);

  if (!activeAwxUser) return <LoadingPage breadcrumbs tabs />;

  return mayView && userId ? (
    <UserTokensInternal
      userId={userId}
      activeUser={activeAwxUser}
      isOwn={isOwn}
      createRoute={props.createTokenRoute || AwxRoute.CreateUserToken}
    />
  ) : (
    <></>
  );
}

function UserTokensInternal(props: {
  userId: string;
  activeUser: AwxUser;
  isOwn: boolean;
  createRoute: string;
}) {
  const { userId, activeUser, isOwn } = props;
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();

  const tableColumns = useUserTokensColumns();
  const toolbarFilters = useUserTokensFilters();
  const view = useAwxView<Token>({
    url: awxAPI`/users/${userId}/tokens/`,
    toolbarFilters,
    tableColumns,
  });
  const deleteTokens = useDeleteUserTokens(view.unselectItemsAndRefresh);

  const toolbarActions = useMemo<IPageAction<Token>[]>(
    () => [
      ...(isOwn
        ? [
            {
              type: PageActionType.Link,
              selection: PageActionSelection.None,
              variant: ButtonVariant.primary,
              isPinned: true,
              icon: PlusCircleIcon,
              label: t('Create token'),
              href: getPageUrl(props.createRoute, { params: { id: userId } }),
            } as IPageAction<Token>,
            { type: PageActionType.Seperator } as IPageAction<Token>,
          ]
        : []),
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Multiple,
        icon: TrashIcon,
        label: t('Revoke tokens'),
        isDanger: true,
        onClick: deleteTokens,
      },
    ],
    [deleteTokens, getPageUrl, t, userId, props.createRoute, isOwn]
  );

  const rowActions = useMemo<IPageAction<Token>[]>(
    () => [
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: TrashIcon,
        label: t('Revoke token'),
        isDanger: true,
        isPinned: true,
        onClick: (token) => {
          deleteTokens([token]);
        },
      },
    ],
    [deleteTokens, t]
  );

  return (
    <PageLayout>
      <ExternalUserTokenNotice user={isOwn ? activeUser : undefined} />
      {!isOwn && (
        <Alert
          isInline
          variant="info"
          title={t(
            'These are the tokens of another user. You can revoke them, but only the user can create tokens.'
          )}
          data-cy="other-user-tokens"
        />
      )}
      <PageTable<Token>
        id="awx-user-tokens"
        errorStateTitle={t('Error loading tokens')}
        emptyStateTitle={t('There are currently no API tokens.')}
        emptyStateDescription={
          isOwn
            ? t('An API token lets a script or the command line use the API without your password.')
            : undefined
        }
        emptyStateButtonIcon={isOwn ? <PlusCircleIcon /> : undefined}
        emptyStateActions={isOwn ? toolbarActions.slice(0, 1) : undefined}
        tableColumns={tableColumns}
        toolbarFilters={toolbarFilters}
        toolbarActions={toolbarActions}
        rowActions={rowActions}
        {...view}
      />
    </PageLayout>
  );
}

/** Tells people who log in through an external login method that API tokens may not be available to them. */
export function ExternalUserTokenNotice(props: { user?: AwxUser | null }) {
  const { t } = useTranslation();
  if (!props.user?.external_account) return null;
  return (
    <Alert
      isInline
      variant="info"
      title={t('You log in through an external login method')}
      data-cy="external-user-token-notice"
    >
      {t(
        'By default, users who log in through an external login method can not use API tokens: a token would keep working after the person is disabled at the identity provider. An administrator can allow this in the settings. For automation, ask for a local service account with its own token.'
      )}
    </Alert>
  );
}
