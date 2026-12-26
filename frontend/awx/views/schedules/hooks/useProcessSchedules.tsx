import { useCallback } from 'react';
import { usePostRequest } from '../../../../common/crud/usePostRequest';
import { awxAPI } from '../../../common/api/awx-utils';
import { Schedule } from '../../../interfaces/Schedule';
import { useProcessCredentials } from './useProcessCredentials';
import { useProcessInstanceGroups } from './useProcessInstanceGroups';
import { useProcessLabels } from './useProcessLabels';
import { StandardizedFormData } from '../wizard/ScheduleAddWizard';
import {
  ScheduleOriginal,
  getChangedExtraData,
  getChangedPromptFields,
  getNewExtraData,
  getNewPromptFields,
} from './scheduleValues';
import { useParams } from 'react-router-dom';
import { usePatchRequest } from '../../../../common/crud/usePatchRequest';

export type CreateSchedulePayload = {
  name: string;
  description?: string;
  timezone: string;
  rrule: string;
  inventory?: number | null;
  extra_data?: object;
  enabled?: boolean;
  scm_branch?: string;
  job_type?: string;
  job_tags?: string;
  skip_tags?: string;
  limit?: string;
  diff_mode?: boolean;
  verbosity?: number;
  execution_environment?: number | null;
  organization?: number | null;
  forks?: number;
  job_slice_count?: number;
  timeout?: number;
  credentials?:
    | Credential[]
    | {
        id: number;
        name: string;
        credential_type: number;
        passwords_needed?: string[];
        vault_id?: string;
      }[];
  labels?: { name: string; id: number }[];
  instance_groups?: { id: number; name: string }[];
  unified_job_template?: number;
};

export const useProcessSchedule = () => {
  const params = useParams<{ id?: string; schedule_id: string }>();
  const postAccessories = usePostAccessories();
  const postSchedule = usePostRequest<CreateSchedulePayload, Schedule>();
  const updateSchedule = usePatchRequest<CreateSchedulePayload, Schedule>();
  return useCallback(
    async (payloadData: StandardizedFormData, original?: ScheduleOriginal) => {
      const {
        resource,
        prompt,
        schedule_days_to_keep,
        survey,
        enabled,
        launch_config,
        name,
        description,
        rrule,
        timezone,
      } = payloadData;
      const { type, id } = resource;
      const days = schedule_days_to_keep ? Number(schedule_days_to_keep) : undefined;
      const common = {
        name,
        description,
        rrule,
        timezone,
        ...(enabled === undefined ? {} : { enabled }),
      };

      if (original) {
        // Only what the user changed is sent.
        const changed: { [key: string]: unknown } = {};
        if (name !== original.schedule.name) changed.name = name;
        if ((description ?? '') !== (original.schedule.description ?? '')) {
          changed.description = description ?? '';
        }
        if (rrule !== original.rrule) changed.rrule = rrule;
        if (timezone !== original.schedule.timezone) changed.timezone = timezone;
        Object.assign(changed, getChangedPromptFields(original, prompt, launch_config));
        const extraData = getChangedExtraData(original, prompt, launch_config, survey, days);
        if (extraData) changed.extra_data = extraData;
        const schedule = Object.keys(changed).length
          ? await updateSchedule(
              awxAPI`/schedules/${(params.schedule_id ?? original.schedule.id).toString()}/`,
              changed as CreateSchedulePayload
            )
          : original.schedule;
        await postAccessories(schedule, {
          launch_config,
          credentials: prompt?.credentials,
          instance_groups: prompt?.instance_groups,
          labels: prompt?.labels,
          organization: prompt?.organization,
          original,
        });
        return { schedule };
      }

      const payload: CreateSchedulePayload = {
        ...common,
        ...getNewPromptFields(prompt, launch_config),
        extra_data: getNewExtraData(prompt, launch_config, survey, days),
      };
      const accessories = {
        launch_config,
        credentials: prompt?.credentials,
        instance_groups: prompt?.instance_groups,
        labels: prompt?.labels,
        organization: prompt?.organization,
      };
      switch (type) {
        case 'inventory_source':
          return {
            schedule: await postSchedule(
              awxAPI`/inventory_sources/${id.toString()}/schedules/`,
              payload
            ),
          };
        case 'project':
          return {
            schedule: await postSchedule(awxAPI`/projects/${id.toString()}/schedules/`, payload),
          };
        case 'system_job_template':
          return {
            schedule: await postSchedule(
              awxAPI`/system_job_templates/${id.toString()}/schedules/`,
              payload
            ),
          };
        case 'workflow_job_template': {
          const schedule = await postSchedule(
            awxAPI`/workflow_job_templates/${id.toString()}/schedules/`,
            payload
          );
          await postAccessories(schedule, accessories);
          return { schedule };
        }
        default: {
          const schedule = await postSchedule(
            awxAPI`/job_templates/${id.toString()}/schedules/`,
            payload
          );
          await postAccessories(schedule, accessories);
          return { schedule };
        }
      }
    },
    [params.schedule_id, updateSchedule, postSchedule, postAccessories]
  );
};

export function usePostAccessories() {
  const processCredentials = useProcessCredentials();
  const processInstanceGroups = useProcessInstanceGroups();
  const processLabels = useProcessLabels();
  return useCallback(
    async (
      schedule: Schedule,
      payload: Pick<StandardizedFormData, 'launch_config'> &
        Partial<
          Pick<
            StandardizedFormData['prompt'],
            'credentials' | 'instance_groups' | 'labels' | 'organization'
          >
        > & { original?: ScheduleOriginal }
    ) => {
      const { original } = payload;
      if (payload.credentials) {
        await processCredentials(
          schedule.id,
          payload.credentials,
          payload.launch_config,
          original?.credentials
        );
      }
      if (payload.instance_groups) {
        await processInstanceGroups(
          schedule.id,
          payload.instance_groups,
          payload.launch_config,
          original?.instanceGroups
        );
      }
      if (payload.labels) {
        await processLabels(
          schedule.id,
          payload.labels,
          payload.launch_config,
          payload.organization,
          original?.labels
        );
      }
    },
    [processCredentials, processInstanceGroups, processLabels]
  );
}
