import { ExecutionEnvironment } from './ExecutionEnvironment';
import { SummaryFieldInventory } from './summary-fields/summary-fields';

export interface WorkflowNode {
  id: number;
  type: string;
  url: string;
  related: {
    labels: string;
    credentials: string;
    instance_groups: string;
    create_approval_template: string;
    success_nodes: string;
    failure_nodes: string;
    always_nodes: string;
    unified_job_template: string;
    workflow_job_template: string;
  };
  summary_fields: {
    job?: {
      description: string;
      elapsed: number;
      failed: boolean;
      id: number;
      name: string;
      status: string;
      type: string;
    };
    workflow_job: {
      id: number;
      name: string;
      description: string;
    };
    workflow_job_template: {
      id: number;
      name: string;
      description: string;
    };
    unified_job_template?: {
      id: number;
      name: string;
      description: string;
      unified_job_type:
        | 'job'
        | 'workflow_job'
        | 'project_update'
        | 'workflow_approval'
        | 'inventory_update'
        | 'system_job';
      timeout?: number;
    };
    inventory: SummaryFieldInventory;
    execution_environment: ExecutionEnvironment;
  };
  created: string;
  modified: string;
  extra_data: {
    days?: number;
    [key: string]: string | number | undefined;
  };
  inventory: number | null;
  scm_branch: string | null;
  job_type: string | null;
  job_tags: string | null;
  skip_tags: string | null;
  limit: string | null;
  diff_mode: boolean | null;
  verbosity: number | null;
  execution_environment: number | null;
  forks: number | null;
  job_slice_count: number | null;
  timeout: number | null;
  workflow_job_template: number;
  unified_job_template: number;
  success_nodes: number[];
  failure_nodes: number[];
  always_nodes: number[];
  all_parents_must_converge: boolean;
  identifier: string;
}

export interface WorkflowJobNode extends WorkflowNode {
  job?: string | number;
}

export interface WorkflowApprovalNode {
  name: string;
  type: 'Workflow Approval';
  all_parents_must_converge: string;
  description?: string;
  timeout?: string;
}
