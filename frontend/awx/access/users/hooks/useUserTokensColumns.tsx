import { Label } from '@patternfly/react-core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DateTimeCell, ITableColumn, TextCell, useGetPageUrl } from '../../../../../framework';
import { useCreatedColumn } from '../../../../common/columns';
import { Token } from '../../../interfaces/Token';
import { AwxRoute } from '../../../main/AwxRoutes';

export function isTokenExpired(token: Token, now = Date.now()) {
  return new Date(token.expires).getTime() <= now;
}

export function useUserTokensColumns(options?: { disableLinks?: boolean; disableSort?: boolean }) {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const createdColumn = useCreatedColumn(options);

  return useMemo<ITableColumn<Token>[]>(
    () => [
      {
        header: t('Description'),
        cell: (token) => (
          <TextCell
            text={token.description || t('No description')}
            to={
              options?.disableLinks
                ? undefined
                : getPageUrl(AwxRoute.UserTokenDetails, {
                    params: { id: token.summary_fields.user.id, tokenid: token.id.toString() },
                  })
            }
          />
        ),
        card: 'name',
        list: 'name',
        maxWidth: 240,
        sort: options?.disableSort ? undefined : 'description',
      },
      {
        header: t('Access'),
        cell: (token) => (
          <TextCell
            text={
              token.scope === 'read'
                ? t('Read only')
                : token.scope === 'write'
                  ? t('Read and write')
                  : token.scope
            }
          />
        ),
        sort: options?.disableSort ? undefined : 'scope',
      },
      {
        header: t('Status'),
        cell: (token) =>
          isTokenExpired(token) ? (
            <Label color="red" data-cy="token-expired">
              {t('Expired')}
            </Label>
          ) : (
            <Label color="green" data-cy="token-active">
              {t('Active')}
            </Label>
          ),
      },
      {
        header: t('Expires'),
        type: 'datetime',
        value: (token) => token.expires,
        sort: options?.disableSort ? undefined : 'expires',
        defaultSort: true,
        defaultSortDirection: 'asc',
      },
      {
        header: t('Last used'),
        cell: (token) =>
          token.last_used ? <DateTimeCell value={token.last_used} /> : <>{t('Never')}</>,
        sort: options?.disableSort ? undefined : 'last_used',
      },
      createdColumn,
    ],
    [createdColumn, getPageUrl, options?.disableLinks, options?.disableSort, t]
  );
}
