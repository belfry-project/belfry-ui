import { action, useVisualizationController } from '@patternfly/react-topology';
import { t } from 'i18next';
import { useCallback } from 'react';
import { useAbortController } from '../../../../../../framework/hooks/useAbortController';
import { parseVariableField } from '../../../../../../framework/utils/codeEditorUtils';
import { requestGet } from '../../../../../common/crud/Data';
import { useDeleteRequest } from '../../../../../common/crud/useDeleteRequest';
import { usePatchRequest } from '../../../../../common/crud/usePatchRequest';
import { usePostRequest } from '../../../../../common/crud/usePostRequest';
import { AwxItemsResponse } from '../../../../common/AwxItemsResponse';
import { awxErrorAdapter } from '../../../../common/adapters/awxErrorAdapter';
import { awxAPI } from '../../../../common/api/awx-utils';
import { useAwxGetAllPages } from '../../../../common/useAwxGetAllPages';
import { getAddedAndRemoved } from '../../../../common/util/getAddedAndRemoved';
import { InstanceGroup } from '../../../../interfaces/InstanceGroup';
import { Label } from '../../../../interfaces/Label';
import type { LaunchConfiguration } from '../../../../interfaces/LaunchConfiguration';
import { Organization } from '../../../../interfaces/Organization';
import { WorkflowNode } from '../../../../interfaces/WorkflowNode';
import { RESOURCE_TYPE, START_NODE_ID } from '../constants';
import {
  getClearedFields,
  getExtraDataToSave,
  getFieldsToSave,
  getInitialPrompt,
} from './stepValues';
import { ControllerState, EdgeStatus, GraphNode, GraphNodeData, SavedStep } from '../types';

interface WorkflowApprovalNode {
  name: string;
  description: string;
  timeout: number;
}

interface CreateWorkflowNodePayload {
  extra_data?: object;
  inventory?: number;
  scm_branch?: string;
  job_type?: string;
  job_tags?: string;
  skip_tags?: string;
  limit?: string;
  diff_mode?: boolean;
  verbosity?: number;
  execution_environment?: number | null;
  forks?: number;
  job_slice_count?: number;
  timeout?: number;
  unified_job_template: number;
  all_parents_must_converge: boolean;
  identifier?: string;
}
type CreatePayloadProperty = keyof CreateWorkflowNodePayload;
/** An edited step can be sent null for a value that must follow its template again. */
type UpdateWorkflowNodePayload = {
  [K in keyof CreateWorkflowNodePayload]?: CreateWorkflowNodePayload[K] | null;
};

export function useSaveVisualizer(templateId: string) {
  const controller = useVisualizationController();
  const abortController = useAbortController();
  const deleteRequest = useDeleteRequest();
  const patchWorkflowNode = usePatchRequest<UpdateWorkflowNodePayload, WorkflowNode>();
  const patchWorkflowNodeApproval = usePatchRequest<WorkflowApprovalNode, WorkflowApprovalNode>();
  const postAssociateNode = usePostRequest<{ id: number }>();
  const postDisassociate = usePostRequest<{ id: number; disassociate: boolean }>();
  const postWorkflowNode = usePostRequest<Partial<CreateWorkflowNodePayload>, WorkflowNode>();
  const postWorkflowNodeApproval = usePostRequest<WorkflowApprovalNode, WorkflowApprovalNode>();
  const processCredentials = useProcessCredentials();
  const processInstanceGroups = useProcessInstanceGroups();
  const processLabels = useProcessLabels();

  const { refresh: workflowNodeRefresh } = useAwxGetAllPages<WorkflowNode>(
    awxAPI`/workflow_job_templates/${templateId ?? ''}/workflow_nodes/`
  );

  return useCallback(async () => {
    const graphNodes = controller
      .getGraph()
      .getNodes()
      .filter((node) => node.getId() !== START_NODE_ID) as GraphNode[];
    const state = controller.getState<ControllerState>();
    const deletedNodeIds: string[] = [];
    const associateSuccessNodes: { sourceId: string; targetId: string }[] = [];
    const associateFailureNodes: { sourceId: string; targetId: string }[] = [];
    const associateAlwaysNodes: { sourceId: string; targetId: string }[] = [];
    const disassociateSuccessNodes: { sourceId: string; targetId: string }[] = [];
    const disassociateFailureNodes: { sourceId: string; targetId: string }[] = [];
    const disassociateAlwaysNodes: { sourceId: string; targetId: string }[] = [];
    const newApprovalNodes: GraphNode[] = [];
    const editedApprovalNodes: GraphNode[] = [];
    const newNodes: GraphNode[] = [];
    const editedNodes: GraphNode[] = [];
    const failedNodes: { node: GraphNode; error: unknown }[] = [];

    /** Waits for all nodes and remembers the ones that could not be saved. */
    async function collectFailures(nodes: GraphNode[], promises: Promise<unknown>[]) {
      const results = await Promise.allSettled(promises);
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          failedNodes.push({ node: nodes[index], error: result.reason });
        }
      });
    }

    function setCreatedNodeId(node: GraphNode, newId: string, answer?: WorkflowNode) {
      const nodeData = node.getData() as GraphNodeData;
      action(() => {
        node.setId(newId.toString());
        node.setData({
          ...nodeData,
          // what the API holds now, for the next edit of the step
          ...(answer ? { saved: { node: answer } } : {}),
          resource: {
            ...nodeData.resource,
            always_nodes: [],
            failure_nodes: [],
            success_nodes: [],
          },
        });
      })();
    }

    async function createApprovalNodes(approvalNodes: GraphNode[]) {
      const promises = approvalNodes.map(async (node) => {
        const nodeData = node.getData() as GraphNodeData;
        const nodeTemplate = node.getData()?.resource?.summary_fields?.unified_job_template;
        const nodeIdentifier = toKeyedObject('identifier', nodeData.resource.identifier);

        if (!nodeTemplate) return;

        const workflowNode = await postWorkflowNode(
          awxAPI`/workflow_job_templates/${state.workflowTemplate.id.toString()}/workflow_nodes/`,
          {
            all_parents_must_converge: nodeData.resource.all_parents_must_converge,
            ...nodeIdentifier,
          },
          abortController.signal
        );

        if (workflowNode && workflowNode.id) {
          await postWorkflowNodeApproval(
            awxAPI`/workflow_job_template_nodes/${workflowNode.id.toString()}/create_approval_template/`,
            {
              name: nodeTemplate.name,
              description: nodeTemplate.description || '',
              timeout: nodeTemplate.timeout || 0,
            },
            abortController.signal
          );
          setCreatedNodeId(node, workflowNode.id.toString());
        }
      });
      await collectFailures(approvalNodes, promises);
    }

    async function updateApprovalNodes(approvalNodes: GraphNode[]) {
      const promises = approvalNodes.map(async (node) => {
        const nodeData = node.getData() as GraphNodeData;
        const nodeTemplate = node.getData()?.resource?.summary_fields?.unified_job_template;
        const nodeIdentifier = toKeyedObject('identifier', nodeData.resource.identifier);

        if (!nodeTemplate) return;

        const workflowNode = await patchWorkflowNode(
          awxAPI`/workflow_job_template_nodes/${node.getId()}/`,
          {
            all_parents_must_converge: nodeData.resource.all_parents_must_converge,
            ...nodeIdentifier,
          },
          abortController.signal
        );

        if (workflowNode && workflowNode.id) {
          // wf approval node doesn't exist, create it
          if (nodeTemplate.id === -1) {
            await postWorkflowNodeApproval(
              awxAPI`/workflow_job_template_nodes/${workflowNode.id.toString()}/create_approval_template/`,
              {
                name: nodeTemplate.name,
                description: nodeTemplate.description || '',
                timeout: nodeTemplate.timeout || 0,
              },
              abortController.signal
            );
            setCreatedNodeId(node, workflowNode.id.toString());
          } else {
            await patchWorkflowNodeApproval(
              awxAPI`/workflow_approval_templates/${nodeTemplate.id.toString()}/`,
              {
                name: nodeTemplate.name,
                description: nodeTemplate.description || '',
                timeout: nodeTemplate.timeout || 0,
              },
              abortController.signal
            );
          }
        }
      });
      await collectFailures(approvalNodes, promises);
    }

    async function createNewNodes(newNodes: GraphNode[]) {
      const promises = newNodes.map(async (node) => {
        const createNodePayload: Partial<CreateWorkflowNodePayload> = {};
        const setValue = <K extends CreatePayloadProperty>(
          key: K,
          value: CreateWorkflowNodePayload[K],
          isPrompt: boolean = false
        ) => {
          if (isPrompt) {
            const prompts = launch_data?.original?.launch_config;
            const promptMapper = {
              diff_mode: prompts?.ask_diff_mode_on_launch,
              extra_data: prompts?.ask_variables_on_launch,
              execution_environment: prompts?.ask_execution_environment_on_launch,
              forks: prompts?.ask_forks_on_launch,
              inventory: prompts?.ask_inventory_on_launch,
              job_slice_count: prompts?.ask_job_slice_count_on_launch,
              job_type: prompts?.ask_job_type_on_launch,
              limit: prompts?.ask_limit_on_launch,
              scm_branch: prompts?.ask_scm_branch_on_launch,
              skip_tags: prompts?.ask_skip_tags_on_launch,
              job_tags: prompts?.ask_tags_on_launch,
              timeout: prompts?.ask_timeout_on_launch,
              verbosity: prompts?.ask_verbosity_on_launch,
            } as Record<K, boolean | undefined>;

            if (!promptMapper[key]) {
              return;
            }
          }

          if (typeof value === 'undefined' || value === null) return;
          // An empty text is only sent when it takes the place of a value of the template.
          if (value === '' && !(isPrompt && getTemplateText(launch_data, key))) return;

          createNodePayload[key] = value;
        };
        const nodeData = node.getData() as GraphNodeData;
        const { launch_data, resource, survey_data } = nodeData;
        const { unified_job_template } = resource.summary_fields;

        if (!unified_job_template) return;

        setValue('all_parents_must_converge', resource.all_parents_must_converge);
        setValue('identifier', resource?.identifier);
        setValue('unified_job_template', unified_job_template.id);

        // Prompt values
        setValue('diff_mode', launch_data?.diff_mode, true);
        setValue('execution_environment', launch_data?.execution_environment, true);
        setValue('forks', launch_data?.forks, true);
        setValue('inventory', launch_data?.inventory?.id, true);
        setValue('job_slice_count', launch_data?.job_slice_count, true);
        setValue('job_tags', tagsToString(launch_data?.job_tags), true);
        setValue('job_type', launch_data?.job_type, true);
        setValue('limit', launch_data?.limit, true);
        setValue('scm_branch', launch_data?.scm_branch, true);
        setValue('skip_tags', tagsToString(launch_data?.skip_tags), true);
        setValue('timeout', launch_data?.timeout, true);
        setValue('verbosity', launch_data?.verbosity, true);

        if (
          unified_job_template.unified_job_type === RESOURCE_TYPE.system_job &&
          resource.extra_data?.days
        ) {
          setValue('extra_data', { days: resource.extra_data.days });
        } else if (launch_data?.extra_vars) {
          setValue('extra_data', parseVariableField(launch_data?.extra_vars), true);
        }
        if (survey_data) {
          setValue('extra_data', {
            ...parseVariableField(launch_data?.extra_vars ?? '---'),
            ...survey_data,
          });
        }

        const newNode = await postWorkflowNode(
          awxAPI`/workflow_job_templates/${state.workflowTemplate.id.toString()}/workflow_nodes/`,
          createNodePayload,
          abortController.signal
        );

        if (!newNode.id) return;
        const newNodeId = newNode.id.toString();
        await processLabels(newNodeId, launch_data);
        await processInstanceGroups(newNodeId, launch_data);
        await processCredentials(newNodeId, launch_data);
        setCreatedNodeId(node, newNodeId.toString(), newNode);
      });
      await collectFailures(newNodes, promises);
    }

    async function updateExistingNodes(editedNodes: GraphNode[]) {
      await collectFailures(
        editedNodes,
        editedNodes.map(async (node) => {
          const updatedNodePayload: UpdateWorkflowNodePayload = {};
          const nodeData = node.getData() as GraphNodeData;
          const nodeId = node.getId();
          const { launch_data, survey_data, resource } = nodeData;
          const { unified_job_template } = resource.summary_fields;

          if (!unified_job_template) return;

          // The step follows its template for every value the user did not set. Only what differs
          // from what the API holds is sent.
          const saved = nodeData.saved?.node ?? resource;
          const surveySpec = nodeData.saved?.survey_spec;
          const launch = nodeData.launch_config ?? launch_data?.original?.launch_config;
          const savedTemplateId =
            saved.summary_fields?.unified_job_template?.id ?? saved.unified_job_template;
          const templateChanged =
            savedTemplateId !== undefined && savedTemplateId !== unified_job_template.id;

          if (resource.all_parents_must_converge !== undefined) {
            updatedNodePayload.all_parents_must_converge = resource.all_parents_must_converge;
          }
          if (resource.identifier) updatedNodePayload.identifier = resource.identifier;
          updatedNodePayload.unified_job_template = unified_job_template.id;

          if (!launch && templateChanged) {
            Object.assign(updatedNodePayload, getClearedFields(saved));
          }
          if (launch) {
            const initial = getInitialPrompt(saved, launch.defaults, launch, surveySpec);
            Object.assign(
              updatedNodePayload,
              getFieldsToSave({ saved, initial, prompt: launch_data, launch, templateChanged })
            );
            if (
              unified_job_template.unified_job_type === RESOURCE_TYPE.system_job &&
              resource.extra_data?.days
            ) {
              updatedNodePayload.extra_data = { days: resource.extra_data.days };
            } else {
              const extraData = getExtraDataToSave({
                saved,
                initial,
                prompt: launch_data,
                survey: survey_data,
                surveySpec: templateChanged ? nodeData.survey_spec : surveySpec,
                launch,
                templateChanged,
              });
              if (extraData !== undefined) updatedNodePayload.extra_data = extraData;
            }
          } else if (
            unified_job_template.unified_job_type === RESOURCE_TYPE.system_job &&
            resource.extra_data?.days
          ) {
            updatedNodePayload.extra_data = { days: resource.extra_data.days };
          }

          const linkedData = templateChanged
            ? getLinkedDataOfNewTemplate(launch_data, launch, nodeData.saved?.linked)
            : launch_data;
          await processLabels(nodeId, linkedData);
          await processInstanceGroups(nodeId, linkedData);
          await processCredentials(nodeId, linkedData);
          const answer = await patchWorkflowNode(
            awxAPI`/workflow_job_template_nodes/${nodeId}/`,
            updatedNodePayload,
            abortController.signal
          );
          // The next edit is compared with what the API holds now.
          if (answer?.id) {
            const latest = node.getData() as GraphNodeData;
            action(() =>
              node.setData({
                ...latest,
                saved: {
                  node: answer,
                  survey_spec: templateChanged ? nodeData.survey_spec : surveySpec,
                },
              })
            )();
          }
        })
      );
    }

    function handleNodeDeletion(node: GraphNode) {
      deletedNodeIds.push(node.getId());
    }

    function handleNewNode(node: GraphNode) {
      const nodeData = node.getData() as GraphNodeData;

      if (
        nodeData.resource.summary_fields?.unified_job_template?.unified_job_type ===
        RESOURCE_TYPE.workflow_approval
      ) {
        newApprovalNodes.push(node);
      } else {
        newNodes.push(node);
      }
    }

    function handleEditNode(node: GraphNode) {
      const nodeData = node.getData() as GraphNodeData;
      if (
        nodeData.resource.summary_fields?.unified_job_template?.unified_job_type ===
        RESOURCE_TYPE.workflow_approval
      ) {
        editedApprovalNodes.push(node);
      } else {
        editedNodes.push(node);
      }
    }

    function handleEdgeModification(node: GraphNode) {
      const nodeData = node.getData() as GraphNodeData;
      const sourceEdges = node.getSourceEdges();
      const {
        resource: { always_nodes = [], failure_nodes = [], success_nodes = [] },
      } = nodeData;

      if (success_nodes.length > 0) {
        success_nodes.forEach((successNodeId) => {
          sourceEdges.forEach((edge) => {
            const { tagStatus } = edge.getData() as { tagStatus: EdgeStatus };
            if (successNodeId.toString() === edge.getTarget().getId()) {
              if (tagStatus !== EdgeStatus.success || !edge.isVisible()) {
                disassociateSuccessNodes.push({
                  sourceId: node.getId(),
                  targetId: successNodeId.toString(),
                });
              }
            }
          });
        });
      }
      if (failure_nodes.length > 0) {
        failure_nodes.forEach((failureNodeId) => {
          sourceEdges.forEach((edge) => {
            const { tagStatus } = edge.getData() as { tagStatus: EdgeStatus };
            if (failureNodeId.toString() === edge.getTarget().getId()) {
              if (tagStatus !== EdgeStatus.danger || !edge.isVisible()) {
                disassociateFailureNodes.push({
                  sourceId: node.getId(),
                  targetId: failureNodeId.toString(),
                });
              }
            }
          });
        });
      }

      if (always_nodes.length > 0) {
        always_nodes.forEach((alwaysNodeId) => {
          sourceEdges.forEach((edge) => {
            const { tagStatus } = edge.getData() as { tagStatus: EdgeStatus };
            if (alwaysNodeId.toString() === edge.getTarget().getId()) {
              if (tagStatus !== EdgeStatus.info || !edge.isVisible()) {
                disassociateAlwaysNodes.push({
                  sourceId: node.getId(),
                  targetId: alwaysNodeId.toString(),
                });
              }
            }
          });
        });
      }

      sourceEdges.forEach((edge) => {
        if (!edge.isVisible()) return;

        const targetId = edge.getTarget().getId();
        const { tagStatus } = edge.getData() as { tagStatus: EdgeStatus };

        switch (tagStatus) {
          case EdgeStatus.success:
            if (!success_nodes?.includes(parseInt(targetId, 10))) {
              associateSuccessNodes.push({ sourceId: node.getId(), targetId });
            }
            break;
          case EdgeStatus.danger:
            if (!failure_nodes?.includes(parseInt(targetId, 10))) {
              associateFailureNodes.push({ sourceId: node.getId(), targetId });
            }
            break;
          case EdgeStatus.info:
            if (!always_nodes?.includes(parseInt(targetId, 10))) {
              associateAlwaysNodes.push({ sourceId: node.getId(), targetId });
            }
            break;
          default:
            break;
        }
      });
    }

    graphNodes.forEach((node) => {
      const nodeId = node.getId();
      const nodeState = node.getState<{ modified: boolean }>();
      const isDeleted = !node.isVisible();
      const isNewNode = nodeId.includes('unsavedNode');
      const isEdited = Boolean(nodeState?.modified) && !isDeleted && !isNewNode;

      if (isDeleted && !isNewNode) {
        handleNodeDeletion(node);
      }
      if (isNewNode && !isDeleted) {
        handleNewNode(node);
      }
      if (isEdited && !isDeleted) {
        handleEditNode(node);
      }
    });

    await createApprovalNodes(newApprovalNodes);
    await createNewNodes(newNodes);
    await updateApprovalNodes(editedApprovalNodes);
    await updateExistingNodes(editedNodes);
    if (failedNodes.length > 0) {
      // The changes stay in the editor so the user can correct them and save again.
      throw new Error(
        failedNodes
          .map(({ node, error }) =>
            t('The node "{{name}}" could not be saved: {{reason}}', {
              name: getNodeName(node),
              reason: getErrorReason(error),
            })
          )
          .join('\n')
      );
    }
    graphNodes.forEach((node) => {
      const nodeState = node.getState<{ modified: boolean }>();
      const isDeleted = !node.isVisible();
      const isEdited = Boolean(nodeState?.modified) && !isDeleted;

      if (isEdited) {
        handleEdgeModification(node);
      }
    });

    await Promise.all(
      disassociateSuccessNodes.map((node) =>
        postDisassociate(
          awxAPI`/workflow_job_template_nodes/${node.sourceId}/success_nodes/`,
          {
            id: Number(node.targetId),
            disassociate: true,
          },
          abortController.signal
        )
      )
    );
    await Promise.all(
      disassociateFailureNodes.map((node) =>
        postDisassociate(
          awxAPI`/workflow_job_template_nodes/${node.sourceId}/failure_nodes/`,
          {
            id: Number(node.targetId),
            disassociate: true,
          },
          abortController.signal
        )
      )
    );
    await Promise.all(
      disassociateAlwaysNodes.map((node) =>
        postDisassociate(
          awxAPI`/workflow_job_template_nodes/${node.sourceId}/always_nodes/`,
          {
            id: Number(node.targetId),
            disassociate: true,
          },
          abortController.signal
        )
      )
    );
    await Promise.all(
      associateSuccessNodes.map((node) =>
        postAssociateNode(
          awxAPI`/workflow_job_template_nodes/${node.sourceId}/success_nodes/`,
          {
            id: Number(node.targetId),
          },
          abortController.signal
        )
      )
    );
    await Promise.all(
      associateFailureNodes.map((node) =>
        postAssociateNode(
          awxAPI`/workflow_job_template_nodes/${node.sourceId}/failure_nodes/`,
          {
            id: Number(node.targetId),
          },
          abortController.signal
        )
      )
    );
    await Promise.all(
      associateAlwaysNodes.map((node) =>
        postAssociateNode(
          awxAPI`/workflow_job_template_nodes/${node.sourceId}/always_nodes/`,
          {
            id: Number(node.targetId),
          },
          abortController.signal
        )
      )
    );
    await Promise.all(
      deletedNodeIds.map((id) =>
        deleteRequest(awxAPI`/workflow_job_template_nodes/${id}/`, abortController.signal)
      )
    );

    action(() => {
      workflowNodeRefresh();
      controller.setState({ ...state, modified: false });
      controller
        .getElements()
        .forEach((element) => element.setState({ ...element.getState(), modified: false }));
    })();
  }, [
    controller,
    abortController,
    deleteRequest,
    patchWorkflowNode,
    patchWorkflowNodeApproval,
    postAssociateNode,
    postDisassociate,
    postWorkflowNode,
    postWorkflowNodeApproval,
    processCredentials,
    processInstanceGroups,
    processLabels,
    workflowNodeRefresh,
  ]);
}

function getNodeName(node: GraphNode) {
  const nodeData = node.getData();
  return (
    node.getLabel() ||
    nodeData?.resource?.summary_fields?.unified_job_template?.name ||
    node.getId()
  );
}

function getErrorReason(error: unknown) {
  const { genericErrors, fieldErrors } = awxErrorAdapter(error);
  const messages = [...genericErrors, ...fieldErrors].map((err) => err.message).filter(Boolean);
  if (messages.length > 0) return messages.join(' ');
  return error instanceof Error ? error.message : String(error);
}

/** The text the template has for a field that the user can empty. */
function getTemplateText(launchData: GraphNodeData['launch_data'], key: string) {
  const defaults = launchData?.original?.launch_config?.defaults;
  if (key === 'limit' || key === 'scm_branch' || key === 'job_tags' || key === 'skip_tags') {
    return defaults?.[key];
  }
}

/** The tags of a prompt as the text the API takes: names separated by commas. */
export function tagsToString(tags: { name: string }[] | undefined) {
  return (tags ?? []).map((tag) => tag.name).join(',');
}

export function toKeyedObject(
  key: string,
  value: string | number | undefined | null
): { [key: string]: string | number } | object {
  if ((typeof value === 'string' && value !== '') || typeof value === 'number') {
    return { [key]: value };
  } else {
    return {};
  }
}

async function getDefaultOrganization(): Promise<number> {
  const itemsResponse = await requestGet<AwxItemsResponse<Organization>>(awxAPI`/organizations/`);
  return itemsResponse.results[0].id || 1;
}

/**
 * The credentials, labels and instance groups of a step that got another template: what the user
 * chose for the new template, and nothing for what it does not ask for. What was linked to the step
 * before is removed. The API leaves out the credentials and labels of a template that has none.
 */
function getLinkedDataOfNewTemplate(
  launchData: GraphNodeData['launch_data'] | undefined,
  launch: LaunchConfiguration | null | undefined,
  linked: SavedStep['linked']
) {
  return {
    ...launchData,
    credentials: (launch?.ask_credential_on_launch && launchData?.credentials) || [],
    labels: (launch?.ask_labels_on_launch && launchData?.labels) || [],
    instance_groups: (launch?.ask_instance_groups_on_launch && launchData?.instance_groups) || [],
    original: { ...linked, launch_config: launch ?? undefined },
  } as GraphNodeData['launch_data'];
}

const useProcessLabels = () => {
  const abortController = useAbortController();
  const postDisassociate = usePostRequest<{ id: number; disassociate: boolean }>();
  const postAssociateLabel = usePostRequest<{ name: string; organization: number }>();

  return useCallback(
    async (nodeId: string, launch_data: GraphNodeData['launch_data']) => {
      const hasLabelsPrompt =
        launch_data?.original?.launch_config?.ask_labels_on_launch ||
        launch_data?.labels?.length > 0;
      const existingLabels = launch_data?.original?.labels;

      if (hasLabelsPrompt) {
        const defaultOrganization = launch_data.organization ?? (await getDefaultOrganization());

        const { added, removed } = getAddedAndRemoved(
          launch_data?.original?.labels || [],
          launch_data?.labels || ([] as Label[])
        );

        const disassociationPromises = removed.map((label: { id: number }) =>
          postDisassociate(
            awxAPI`/workflow_job_template_nodes/${nodeId}/labels/`,
            {
              id: label.id,
              disassociate: true,
            },
            abortController.signal
          )
        );

        const associationPromises = added.map(
          (label: { name: string; id?: number; organization?: number }) =>
            postAssociateLabel(
              awxAPI`/workflow_job_template_nodes/${nodeId}/labels/`,
              {
                name: label.name,
                organization: label?.organization ?? defaultOrganization,
              },
              abortController.signal
            )
        );

        await Promise.all([...disassociationPromises, ...associationPromises]);
      } else if (existingLabels) {
        const disassociationPromises = existingLabels.map((label: { id: number }) =>
          postDisassociate(
            awxAPI`/workflow_job_template_nodes/${nodeId}/labels/`,
            {
              id: label.id,
              disassociate: true,
            },
            abortController.signal
          )
        );
        await Promise.all(disassociationPromises);
      }
    },
    [postDisassociate, postAssociateLabel, abortController]
  );
};

const useProcessInstanceGroups = () => {
  const abortController = useAbortController();
  const postDisassociate = usePostRequest<{ id: number; disassociate: boolean }>();
  const postAssociateInstanceGroup = usePostRequest<{ id: number }, InstanceGroup>();

  return useCallback(
    async (nodeId: string, launch_data: GraphNodeData['launch_data']) => {
      const hasInstanceGroupsPrompt =
        launch_data?.original?.launch_config?.ask_instance_groups_on_launch ||
        launch_data?.instance_groups?.length > 0;
      const existingInstanceGroups = launch_data?.original?.instance_groups;

      if (hasInstanceGroupsPrompt) {
        const { added, removed } = getAddedAndRemoved(
          launch_data?.original?.instance_groups || [],
          launch_data?.instance_groups ? launch_data.instance_groups : ([] as { id: number }[])
        );

        const disassociationPromises = removed.map((group: { id: number }) =>
          postDisassociate(
            awxAPI`/workflow_job_template_nodes/${nodeId}/instance_groups/`,
            {
              id: group.id,
              disassociate: true,
            },
            abortController.signal
          )
        );

        const associationPromises = added.map((group) =>
          postAssociateInstanceGroup(
            awxAPI`/workflow_job_template_nodes/${nodeId}/instance_groups/`,
            {
              id: group.id,
            },
            abortController.signal
          )
        );

        await Promise.all([...disassociationPromises, ...associationPromises]);
      } else if (existingInstanceGroups) {
        const disassociationPromises = existingInstanceGroups.map((group: { id: number }) =>
          postDisassociate(
            awxAPI`/workflow_job_template_nodes/${nodeId}/instance_groups/`,
            {
              id: group.id,
              disassociate: true,
            },
            abortController.signal
          )
        );
        await Promise.all(disassociationPromises);
      }
    },
    [postDisassociate, postAssociateInstanceGroup, abortController]
  );
};

const useProcessCredentials = () => {
  const abortController = useAbortController();
  const postDisassociate = usePostRequest<{ id: number; disassociate: boolean }>();
  const postAssociateCredential = usePostRequest<{ id: number }, Credential>();

  return useCallback(
    async (nodeId: string, launch_data: GraphNodeData['launch_data']) => {
      const promptCredentials = launch_data?.credentials || [];
      const templateCredentials = launch_data?.original?.launch_config?.defaults?.credentials || [];
      const nodeCredentials = launch_data?.original?.credentials || [];

      if (launch_data?.credentials) {
        const { added, removed } = getAddedAndRemovedCredentials(
          nodeCredentials,
          promptCredentials,
          templateCredentials
        );
        const disassociationPromises = removed.map((credential: { id: number }) =>
          postDisassociate(
            awxAPI`/workflow_job_template_nodes/${nodeId}/credentials/`,
            {
              id: credential.id,
              disassociate: true,
            },
            abortController.signal
          )
        );

        const associationPromises = added.map((credential) =>
          postAssociateCredential(
            awxAPI`/workflow_job_template_nodes/${nodeId}/credentials/`,
            {
              id: credential.id,
            },
            abortController.signal
          )
        );

        await Promise.all([...disassociationPromises, ...associationPromises]);
      }
    },
    [postDisassociate, postAssociateCredential, abortController]
  );
};

interface Credential {
  id: number;
  name: string;
  credential_type: number;
}
const getAddedAndRemovedCredentials = (
  nodeCredentials: Credential[],
  promptCredentials: Credential[],
  templateCredentials: Credential[]
) => {
  // Step 1: Get the aggregate credentials from the template and node
  const aggregateCredentials = [...nodeCredentials, ...templateCredentials];

  // Missing step - vault ids are not being compared

  // Step 2: Add credentials from prompt that are not in the aggregate
  const added = promptCredentials.filter(
    (promptCredential) =>
      !aggregateCredentials.find(
        (aggregateCredential) => aggregateCredential.id === promptCredential.id
      )
  );

  // Step 3: Remove credentials from the aggregate that are not in the prompt
  const removed = nodeCredentials.filter(
    (nodeCredential) =>
      !promptCredentials.find((promptCredential) => promptCredential.id === nodeCredential.id)
  );

  return { added, removed };
};
