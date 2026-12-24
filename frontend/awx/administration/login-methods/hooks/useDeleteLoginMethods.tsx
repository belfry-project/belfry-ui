import { useTranslation } from 'react-i18next';
import { compareStrings } from '../../../../../framework';
import { getItemKey, requestDelete } from '../../../../common/crud/Data';
import { awxAPI } from '../../../common/api/awx-utils';
import { useAwxBulkConfirmation } from '../../../common/useAwxBulkConfirmation';
import { Authenticator } from '../../../interfaces/Authenticator';
import { countEnabledOthers, getLinkedUserCount, isLocalLoginDisabled } from '../loginMethodUsage';
import { useLoginMethodsColumns } from './useLoginMethodsColumns';

export function useDeleteLoginMethods(onComplete: (items: Authenticator[]) => void) {
  const { t } = useTranslation();
  const columns = useLoginMethodsColumns({ disableLinks: true, disableSort: true });
  const bulkAction = useAwxBulkConfirmation<Authenticator>();

  return (items: Authenticator[]) => {
    void (async () => {
      const sorted = [...items].sort((l, r) => compareStrings(l.name, r.name));
      // Find out what the deletion means before asking
      const counts = await Promise.all(sorted.map((item) => getLinkedUserCount(item.id)));
      const [localLoginDisabled, enabledOthers] = await Promise.all([
        isLocalLoginDisabled(),
        countEnabledOthers(sorted.map((item) => item.id)).catch(() => 1),
      ]);

      const alertPrompts: string[] = [];
      sorted.forEach((item, index) => {
        const count = counts[index];
        if (count === undefined) {
          alertPrompts.push(
            t(
              '{{name}}: the number of users who log in with it is not known. Users who log in with it can no longer do so.',
              { name: item.name }
            )
          );
        } else if (count > 0) {
          alertPrompts.push(
            t(
              '{{name}}: {{count}} users are linked to it. They are not deleted, but they can no longer log in with it and have no password. Set a password for them if they should still be able to log in.',
              { name: item.name, count }
            )
          );
        }
      });
      if (localLoginDisabled && enabledOthers === 0) {
        alertPrompts.push(
          t(
            'Local login is turned off and this removes the last enabled login method. Nobody could log in anymore, so the server refuses this.'
          )
        );
      }

      bulkAction({
        title: t('Delete login methods', { count: sorted.length }),
        prompt: t('This can not be undone. The login methods and their mappings are removed.'),
        alertPrompts,
        confirmText: t('Yes, I confirm that I want to delete {{count}} login methods.', {
          count: sorted.length,
        }),
        actionButtonText: t('Delete login methods', { count: sorted.length }),
        items: sorted,
        keyFn: getItemKey,
        isDanger: true,
        confirmationColumns: columns,
        actionColumns: columns,
        onComplete,
        actionFn: (item: Authenticator, signal) =>
          requestDelete(awxAPI`/authenticators/${item.id.toString()}/`, signal),
      });
    })();
  };
}
