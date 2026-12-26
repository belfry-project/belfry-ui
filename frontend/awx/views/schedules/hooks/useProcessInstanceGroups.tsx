import { useCallback } from 'react';
import { useAbortController } from '../../../../../framework/hooks/useAbortController';
import { usePostRequest } from '../../../../common/crud/usePostRequest';
import { awxAPI } from '../../../common/api/awx-utils';
import { getAssociationChanges } from './scheduleValues';
import { InstanceGroup } from '../../../interfaces/InstanceGroup';
import { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import { PromptFormValues } from '../../../resources/templates/WorkflowVisualizer/types';

export const useProcessInstanceGroups = () => {
  const abortController = useAbortController();
  const postDisassociate = usePostRequest<{ id: number; disassociate: boolean }>();
  const postAssociateInstanceGroup = usePostRequest<{ id: number }, InstanceGroup>();

  return useCallback(
    async (
      scheduleId: number,
      instance_groups: PromptFormValues['instance_groups'],
      launch_config: LaunchConfiguration | null,
      saved: { id: number }[] = []
    ) => {
      if (!launch_config?.ask_instance_groups_on_launch) return;
      const { added, removed } = getAssociationChanges(
        instance_groups,
        saved,
        launch_config.defaults.instance_groups
      );
      const disassociationPromises = removed.map((group) =>
        postDisassociate(
          awxAPI`/schedules/${scheduleId.toString()}/instance_groups/`,
          {
            id: group.id,
            disassociate: true,
          },
          abortController.signal
        )
      );

      const associationPromises = added.map((group) =>
        postAssociateInstanceGroup(
          awxAPI`/schedules/${scheduleId.toString()}/instance_groups/`,
          {
            id: group.id,
          },
          abortController.signal
        )
      );

      await Promise.all([...disassociationPromises, ...associationPromises]);
    },
    [postDisassociate, postAssociateInstanceGroup, abortController]
  );
};
