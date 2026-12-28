import { useCallback } from 'react';
import { awxAPI } from '../../../../common/api/awx-utils';
import { stringIsUUID } from '../../../../common/util/strings';
import { requestGet } from '../../../../../common/crud/Data';
import { AwxItemsResponse } from '../../../../common/AwxItemsResponse';
import type { Credential } from '../../../../interfaces/Credential';
import type { InstanceGroup } from '../../../../interfaces/InstanceGroup';
import type { Label } from '../../../../interfaces/Label';
import type { LaunchConfiguration } from '../../../../interfaces/LaunchConfiguration';
import type { Survey } from '../../../../interfaces/Survey';
import {
  AllResources,
  EdgeStatus,
  GraphNode,
  NodeResource,
  PromptFormValues,
  UnifiedJobType,
  WizardFormValues,
} from '../types';
import { getConvergenceType, getValueBasedOnJobType, shouldHideOtherStep } from '../wizard/helpers';
import { getTemplateKey } from '../wizard/templateValues';
import { RESOURCE_TYPE } from '../constants';
import { getInitialPrompt, getSavedAnswers } from './stepValues';

interface WizardStepState {
  nodeTypeStep: Partial<WizardFormValues>;
  nodePromptsStep?: { prompt: Partial<PromptFormValues> };
  /** The survey of the template, kept in the step to know which answers are still the default. */
  surveySpec?: Survey;
}

export function useNodeTypeStepDefaults(): (node?: GraphNode) => CommonNodeValues {
  return useCallback((node?: GraphNode) => {
    if (!node) {
      return defaultMapper;
    }

    const nodeData = node?.getData();
    const { resource } = nodeData || {};
    const nodeUJT = resource?.summary_fields?.unified_job_template;
    const nodeType = nodeUJT?.unified_job_type;
    const nodeIdentifier = stringIsUUID(resource?.identifier || '') ? '' : resource?.identifier;
    const nodeConvergence = getConvergenceType(resource?.all_parents_must_converge);
    const nodeDaysToKeep = resource?.extra_data?.days;
    const approvalTimeout = nodeUJT?.timeout;
    const approvalName = nodeType ? getValueBasedOnJobType(nodeType, '', nodeUJT?.name ?? '') : '';
    const approvalDescription = nodeType
      ? getValueBasedOnJobType(nodeType, '', nodeUJT?.description ?? '')
      : '';

    return {
      approval_description: approvalDescription ?? defaultMapper.approval_description,
      approval_name: approvalName ?? defaultMapper.approval_name,
      approval_timeout: approvalTimeout ?? defaultMapper.approval_timeout,
      node_alias: nodeIdentifier ?? defaultMapper.node_alias,
      node_convergence: nodeConvergence ?? defaultMapper.node_convergence,
      node_days_to_keep: nodeDaysToKeep ?? defaultMapper.node_days_to_keep,
      resource: nodeUJT ?? defaultMapper.resource,
      node_type: nodeType || defaultMapper.node_type,
    };
  }, []);
}

type CommonNodeValues = Omit<WizardFormValues, 'prompt' | 'launch_config' | 'survey'>;
const defaultMapper: CommonNodeValues = {
  approval_description: '',
  approval_name: '',
  approval_timeout: 0,
  node_alias: '',
  node_convergence: 'any',
  node_days_to_keep: 30,
  resource: null,
  node_type: RESOURCE_TYPE.job,
  node_status_type: EdgeStatus.info,
};

export function useGetInitialValues(): (node: GraphNode) => Promise<WizardStepState> {
  const nodeTypeStepDefaults = useNodeTypeStepDefaults();
  return useCallback(
    async (node: GraphNode): Promise<WizardStepState> => {
      const nodeTypeStep = nodeTypeStepDefaults(node);
      nodeTypeStep.resource = await getFullResource(node, nodeTypeStep.resource);
      const nodeData = node.getData();
      const nodeId = node.getId();
      const isNewNode = nodeId.includes('unsavedNode');

      const launch = await getLaunchData(node);
      const hidePromptStep = launch ? shouldHideOtherStep(launch) : true;
      const hideSurveyStep = launch?.survey_enabled === false;

      const nodeCredentials =
        launch?.ask_credential_on_launch && !isNewNode ? await getCredentialData(nodeId) : [];
      const nodeLabels =
        launch?.ask_labels_on_launch && !isNewNode ? await getLabelData(nodeId) : [];
      const nodeInstanceGroups =
        launch?.ask_instance_groups_on_launch && !isNewNode
          ? await getInstanceGroupData(nodeId)
          : [];

      const prompt = nodeData?.launch_data;
      const original = {
        credentials: nodeCredentials,
        instance_groups: nodeInstanceGroups,
        labels: nodeLabels,
      };

      let aggregateCredentials;

      const UJT = nodeData?.resource?.summary_fields?.unified_job_template;
      if (UJT?.id && UJT?.unified_job_type === RESOURCE_TYPE.job) {
        const templateCredentials = await getTemplateCredentialData(UJT.id.toString());

        aggregateCredentials = getAggregateCredentials(
          nodeCredentials,
          prompt?.credentials,
          templateCredentials
        );
      }

      // What the API holds for the step. A new step holds nothing of its own.
      const saved = isNewNode ? undefined : nodeData?.saved?.node ?? nodeData?.resource;
      const surveySpec = launch?.survey_enabled
        ? await getSurveySpec(nodeData?.resource?.summary_fields?.unified_job_template)
        : undefined;
      const initial = getInitialPrompt(saved, launch?.defaults, launch, surveySpec);
      const surveyValues = surveySpec?.spec
        ? getSavedAnswers(saved, launch, surveySpec)
        : saved?.extra_data;

      const nodePromptsValues = {
        credentials: aggregateCredentials ?? (nodeCredentials || []),
        diff_mode: prompt?.diff_mode ?? initial.diff_mode,
        execution_environment: prompt?.execution_environment ?? initial.execution_environment,
        extra_vars: prompt?.extra_vars ?? initial.extra_vars,
        forks: prompt?.forks ?? initial.forks,
        instance_groups: prompt?.instance_groups ?? (nodeInstanceGroups || []),
        inventory: prompt?.inventory ?? initial.inventory,
        job_slice_count: prompt?.job_slice_count ?? initial.job_slice_count,
        job_tags: prompt?.job_tags ?? initial.job_tags,
        job_type: prompt?.job_type ?? initial.job_type,
        labels: prompt?.labels ?? (nodeLabels || []),
        limit: prompt?.limit ?? initial.limit,
        scm_branch: prompt?.scm_branch ?? initial.scm_branch,
        skip_tags: prompt?.skip_tags ?? initial.skip_tags,
        timeout: prompt?.timeout ?? initial.timeout,
        verbosity: prompt?.verbosity ?? initial.verbosity,
        launch_config: launch,
        original,
      };

      return {
        nodeTypeStep: {
          ...nodeTypeStep,
          // known from the start, so a quick "Next" does not skip the prompts or lose their values
          launch_config: launch && (!hidePromptStep || launch.survey_enabled) ? launch : null,
          launch_template: getTemplateKey(nodeTypeStep.resource),
          ...(hidePromptStep ? {} : { prompt: nodePromptsValues }),
        },
        ...(hidePromptStep ? {} : { nodePromptsStep: { prompt: nodePromptsValues } }),
        ...(hideSurveyStep
          ? {}
          : {
              survey: {
                survey: nodeData?.survey_data ?? surveyValues,
                survey_template: getTemplateKey(nodeTypeStep.resource),
              },
            }),
        surveySpec,
      };
    },
    [nodeTypeStepDefaults]
  );
}

export async function getSurveySpec(template?: Pick<NodeResource, 'id' | 'unified_job_type'>) {
  if (!template) return;

  if (template.unified_job_type === RESOURCE_TYPE.job) {
    return await requestGet<Survey>(awxAPI`/job_templates/${template.id.toString()}/survey_spec/`);
  }
  if (template.unified_job_type === RESOURCE_TYPE.workflow_job) {
    return await requestGet<Survey>(
      awxAPI`/workflow_job_templates/${template.id.toString()}/survey_spec/`
    );
  }
}

export async function getLaunchData(node: GraphNode) {
  const unifiedJobTemplate = node?.getData()?.resource?.summary_fields?.unified_job_template;
  if (!unifiedJobTemplate) return;

  const { unified_job_type, id } = unifiedJobTemplate;

  if (unified_job_type === RESOURCE_TYPE.workflow_job) {
    return await requestGet<LaunchConfiguration>(
      awxAPI`/workflow_job_templates/${id.toString()}/launch/`
    );
  } else if (unified_job_type === RESOURCE_TYPE.job) {
    return await requestGet<LaunchConfiguration>(awxAPI`/job_templates/${id.toString()}/launch/`);
  }
}

const resourcePath: Partial<Record<UnifiedJobType, string>> = {
  [RESOURCE_TYPE.job]: 'job_templates',
  [RESOURCE_TYPE.workflow_job]: 'workflow_job_templates',
  [RESOURCE_TYPE.project_update]: 'projects',
  [RESOURCE_TYPE.inventory_update]: 'inventory_sources',
  [RESOURCE_TYPE.system_job]: 'system_job_templates',
};

/**
 * The step only holds a summary of its resource. The form needs the same object as when the user
 * chooses it from the list, for example for the kind of a management job. Without the right to read
 * the resource the summary is used.
 */
async function getFullResource(node: GraphNode, summary: WizardFormValues['resource']) {
  const template = node.getData()?.resource?.summary_fields?.unified_job_template;
  const path = template?.unified_job_type && resourcePath[template.unified_job_type];
  if (!summary || !template || !path) return summary;
  try {
    const resource = await requestGet<AllResources>(awxAPI`/${path}/${template.id.toString()}/`);
    return { ...summary, ...resource } as AllResources;
  } catch {
    return summary;
  }
}

async function getRelated<T>(endpoint: string): Promise<T[]> {
  const itemsResponse = await requestGet<AwxItemsResponse<T>>(endpoint);
  if (itemsResponse.results.length >= 1) {
    return itemsResponse.results;
  }
  return [];
}
async function getCredentialData(nodeId: string) {
  return getRelated<Credential>(awxAPI`/workflow_job_template_nodes/${nodeId}/credentials/`);
}
async function getLabelData(nodeId: string) {
  return getRelated<Label>(awxAPI`/workflow_job_template_nodes/${nodeId}/labels/`);
}
async function getInstanceGroupData(nodeId: string) {
  return getRelated<InstanceGroup>(awxAPI`/workflow_job_template_nodes/${nodeId}/instance_groups/`);
}
async function getTemplateCredentialData(templateId: string) {
  return getRelated<Credential>(awxAPI`/job_templates/${templateId}/credentials/`);
}

type AggregateCredential =
  | {
      id: number;
      name: string;
      credential_type: number;
      passwords_needed?: string[];
      vault_id?: string;
    }
  | Credential;
function getAggregateCredentials(
  nodeCredentials: AggregateCredential[] = [],
  promptCredentials?: AggregateCredential[],
  templateCredentials: AggregateCredential[] = []
) {
  // The credentials of the step, or the ones the user chose when the step was edited before.
  // Several of one type are possible, for example vault credentials.
  const own = promptCredentials ?? nodeCredentials;
  // A credential of the template is replaced by a credential of the same type.
  const kept = templateCredentials.filter(
    (templateCredential) =>
      !own.some((credential) => credential.credential_type === templateCredential.credential_type)
  );
  return [...kept, ...own];
}
