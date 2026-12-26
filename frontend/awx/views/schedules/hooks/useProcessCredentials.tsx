import { useCallback } from 'react';
import { useAbortController } from '../../../../../framework/hooks/useAbortController';
import { usePostRequest } from '../../../../common/crud/usePostRequest';
import { awxAPI } from '../../../common/api/awx-utils';
import { getAssociationChanges } from './scheduleValues';
import { Credential } from '../../../interfaces/Credential';
import { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import { PromptFormValues } from '../../../resources/templates/WorkflowVisualizer/types';

export const useProcessCredentials = () => {
  const abortController = useAbortController();
  const postDisassociate = usePostRequest<{ id: number; disassociate: boolean }>();
  const postAssociateCredential = usePostRequest<{ id: number }, Credential>();

  return useCallback(
    async (
      scheduleId: number,
      credentials: PromptFormValues['credentials'],
      launch_config: LaunchConfiguration | null,
      saved: { id: number }[] = []
    ) => {
      if (!launch_config?.ask_credential_on_launch) return;
      const { added, removed } = getAssociationChanges(
        credentials as { id: number }[],
        saved,
        launch_config?.defaults.credentials
      );
      const disassociationPromises = removed.map((credential) =>
        postDisassociate(
          awxAPI`/schedules/${scheduleId.toString()}/credentials/`,
          {
            id: credential.id,
            disassociate: true,
          },
          abortController.signal
        )
      );

      const associationPromises = added.map((credential) =>
        postAssociateCredential(
          awxAPI`/schedules/${scheduleId.toString()}/credentials/`,
          {
            id: credential.id,
          },
          abortController.signal
        )
      );

      await Promise.all([...disassociationPromises, ...associationPromises]);
    },
    [postDisassociate, postAssociateCredential, abortController]
  );
};
