import { Switch } from '@patternfly/react-core';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mutate } from 'swr';
import {
  ITableColumn,
  TextCell,
  usePageAlertToaster,
  useGetPageUrl,
} from '../../../../../framework';
import { requestPatch } from '../../../../common/crud/Data';
import { awxAPI } from '../../../common/api/awx-utils';
import { useAwxErrorMessageParser } from '../../../common/adapters/awxErrorAdapter';
import { Authenticator } from '../../../interfaces/Authenticator';
import { AwxRoute } from '../../../main/AwxRoutes';
import { getLoginMethodTypeLabel } from '../loginMethodTypes';

export function EnabledSwitch(props: { authenticator: Authenticator; disabled?: boolean }) {
  const { authenticator } = props;
  const { t } = useTranslation();
  const alertToaster = usePageAlertToaster();
  const [busy, setBusy] = useState(false);
  const parseError = useAwxErrorMessageParser();
  return (
    <Switch
      id={`login-method-enabled-${authenticator.id}`}
      data-cy={`enabled-${authenticator.id}`}
      aria-label={t('Enabled: {{name}}', { name: authenticator.name })}
      isChecked={authenticator.enabled}
      isDisabled={busy || props.disabled}
      onChange={(_event, enabled) => {
        setBusy(true);
        // Only the flag: the API keeps the configuration (and the secret) as it is
        requestPatch(awxAPI`/authenticators/${String(authenticator.id)}/`, { enabled })
          .then(() => mutate(() => true))
          .catch((error: unknown) => {
            alertToaster.addAlert({
              variant: 'danger',
              title: enabled
                ? t('Could not turn on {{name}}', { name: authenticator.name })
                : t('Could not turn off {{name}}', { name: authenticator.name }),
              children: parseError(error as Error).message,
            });
          })
          .finally(() => setBusy(false));
      }}
    />
  );
}

export function useLoginMethodsColumns(options?: {
  disableLinks?: boolean;
  disableSort?: boolean;
}) {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  return useMemo<ITableColumn<Authenticator>[]>(
    () => [
      {
        header: t('Name'),
        cell: (authenticator) => (
          <TextCell
            text={authenticator.name}
            to={
              options?.disableLinks
                ? undefined
                : getPageUrl(AwxRoute.LoginMethodDetails, { params: { id: authenticator.id } })
            }
          />
        ),
        card: 'name',
        list: 'name',
        sort: options?.disableSort ? undefined : 'name',
      },
      {
        header: t('Type'),
        cell: (authenticator) => <TextCell text={getLoginMethodTypeLabel(authenticator.type, t)} />,
        sort: options?.disableSort ? undefined : 'type',
      },
      {
        header: t('Enabled'),
        cell: (authenticator) =>
          options?.disableLinks ? (
            <TextCell text={authenticator.enabled ? t('Yes') : t('No')} />
          ) : (
            <EnabledSwitch authenticator={authenticator} />
          ),
        sort: options?.disableSort ? undefined : 'enabled',
      },
      {
        header: t('Order'),
        type: 'count',
        value: (authenticator) => authenticator.order,
        sort: options?.disableSort ? undefined : 'order',
        defaultSort: true,
        defaultSortDirection: 'asc',
      },
    ],
    [t, getPageUrl, options?.disableLinks, options?.disableSort]
  );
}
