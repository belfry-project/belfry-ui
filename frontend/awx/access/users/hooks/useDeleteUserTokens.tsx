import { useTranslation } from 'react-i18next';
import { compareStrings } from '../../../../../framework';
import { getItemKey, requestDelete } from '../../../../common/crud/Data';
import { awxAPI } from '../../../common/api/awx-utils';
import { useAwxBulkConfirmation } from '../../../common/useAwxBulkConfirmation';
import { Token } from '../../../interfaces/Token';
import { useUserTokensColumns } from './useUserTokensColumns';

export function useDeleteUserTokens(onComplete: (items: Token[]) => void) {
  const { t } = useTranslation();
  const userTokensColumns = useUserTokensColumns({ disableLinks: true, disableSort: true });
  const bulkAction = useAwxBulkConfirmation<Token>();
  const deleteTokens = (tokens: Token[]) => {
    bulkAction({
      title: tokens.length === 1 ? t('Revoke token') : t('Revoke tokens'),
      prompt: t(
        'A revoked token stops working at once and can not be restored. Scripts that use it will get an authentication error.'
      ),
      confirmText:
        tokens.length === 1
          ? t('Yes, I confirm that I want to revoke this token.')
          : t('Yes, I confirm that I want to revoke these {{count}} tokens.', {
              count: tokens.length,
            }),
      actionButtonText: tokens.length === 1 ? t('Revoke token') : t('Revoke tokens'),
      items: tokens.sort((l, r) =>
        compareStrings(l.summary_fields.user.username, r.summary_fields.user.username)
      ),
      keyFn: getItemKey,
      isDanger: true,
      confirmationColumns: userTokensColumns,
      actionColumns: userTokensColumns,
      onComplete,
      actionFn: (token: Token, signal) =>
        requestDelete(awxAPI`/tokens/${token.id.toString()}/`, signal),
    });
  };
  return deleteTokens;
}
