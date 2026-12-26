import { BaseNode, VisualizationProvider } from '@patternfly/react-topology';
import { awxAPI } from '../../../../common/api/awx-utils';
import { NodeEditWizard } from './NodeEditWizard';

// With one template in the list the field fills itself, so these tests use more than one.
const templates = [
  { id: 100, name: 'First template', type: 'job_template', summary_fields: {} },
  { id: 101, name: 'Second template', type: 'job_template', summary_fields: {} },
  { id: 102, name: 'Third template', type: 'job_template', summary_fields: {} },
];
const workflows = [
  { id: 200, name: 'First workflow', type: 'workflow_job_template', summary_fields: {} },
  { id: 201, name: 'Second workflow', type: 'workflow_job_template', summary_fields: {} },
];
const projects = [
  { id: 300, name: 'First project', type: 'project' },
  { id: 301, name: 'Second project', type: 'project' },
];

function getNode(unified_job_template: object, saved: object = {}) {
  const node = new BaseNode();
  node.setId('1');
  node.setData({
    resource: {
      id: 1,
      extra_data: {},
      identifier: 'my_step',
      ...saved,
      type: 'workflow_job_template_node',
      all_parents_must_converge: true,
      summary_fields: { unified_job_template },
    },
    launch_data: {},
  });
  return node;
}

function mount(unified_job_template: object, saved: object = {}) {
  cy.mount(
    <VisualizationProvider>
      <NodeEditWizard node={getNode(unified_job_template, saved)} />
    </VisualizationProvider>
  );
}

describe('NodeEditWizard: the chosen resource', () => {
  beforeEach(() => {
    const list = (results: object[]) => ({ count: results.length, results });
    cy.intercept('GET', awxAPI`/job_templates/?*`, list(templates)).as('templates');
    cy.intercept('GET', awxAPI`/workflow_job_templates/?*`, list(workflows)).as('workflows');
    cy.intercept('GET', awxAPI`/projects/?*`, list(projects)).as('projects');
    [...templates, ...workflows, ...projects].forEach((item) => {
      cy.intercept('GET', new RegExp(`/${item.type}s/${item.id}/$`), item);
    });
    cy.intercept('GET', awxAPI`/job_templates/*/credentials/`, list([]));
    cy.intercept('GET', awxAPI`/workflow_job_template_nodes/1/*/`, list([]));
    const launch = {
      ask_limit_on_launch: true,
      defaults: { inventory: {}, job_tags: '', skip_tags: '' },
    };
    cy.intercept('GET', awxAPI`/job_templates/*/launch/`, launch).as('launch');
    cy.intercept('GET', awxAPI`/workflow_job_templates/*/launch/`, launch);
    cy.intercept('GET', awxAPI`/execution_environments/**`, cy.spy().as('environments'));
  });

  const field = '[data-cy="job-template-select-form-group"] .pf-v5-c-form__group-control';

  it('shows the job template of the step, and the step can be finished', () => {
    mount({ id: 101, name: 'Second template', description: '', unified_job_type: 'job' });
    cy.wait('@templates');
    cy.get(field).should('contain.text', 'Second template');
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="wizard-nav-item-nodePromptsStep"] button').should(
      'have.class',
      'pf-m-current'
    );
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="wizard-section-review"]').should('contain.text', 'Second template');
    cy.get('@environments').should('not.have.been.called');
  });

  it('keeps the saved prompts when the user goes on before the form loaded its data', () => {
    let calls = 0;
    cy.intercept('GET', awxAPI`/job_templates/101/launch/`, (req) => {
      calls++;
      req.reply({
        delay: calls === 1 ? 0 : 3000,
        body: {
          ask_limit_on_launch: true,
          defaults: { inventory: {}, job_tags: '', skip_tags: '', limit: 'of-template' },
        },
      });
    });
    mount(
      { id: 101, name: 'Second template', description: '', unified_job_type: 'job' },
      { limit: 'saved-limit' }
    );
    cy.get(field).should('contain.text', 'Second template');
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="prompt-limit"], [data-cy="limit"]').should('have.value', 'saved-limit');
  });

  it('does not ask for prompts after a change to a type without prompts', () => {
    mount({ id: 101, name: 'Second template', description: '', unified_job_type: 'job' });
    cy.get(field).should('contain.text', 'Second template');
    cy.selectDropdownOptionByResourceName('node-type', 'Project Sync');
    cy.wait('@projects');
    cy.selectDropdownOptionByResourceName('project', 'First project');
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="wizard-section-review"]').should('contain.text', 'First project');
  });

  it('keeps another template that was chosen when going back', () => {
    mount({ id: 101, name: 'Second template', description: '', unified_job_type: 'job' });
    cy.wait('@templates');
    cy.selectDropdownOptionByResourceName('job-template-select', 'Third template');
    cy.get(field).should('contain.text', 'Third template');
    cy.clickButton(/^Next$/);
    cy.clickButton(/^Back$/);
    cy.get(field).should('contain.text', 'Third template');
  });

  it('shows the workflow of the step', () => {
    mount({ id: 201, name: 'Second workflow', description: '', unified_job_type: 'workflow_job' });
    cy.wait('@workflows');
    cy.get(field).should('contain.text', 'Second workflow');
  });

  it('shows the project of the step', () => {
    mount({ id: 301, name: 'Second project', description: '', unified_job_type: 'project_update' });
    cy.wait('@projects');
    cy.get('[data-cy="project-form-group"]').should('contain.text', 'Second project');
  });

  it('shows the summary of a template that the user may not read', () => {
    cy.intercept('GET', awxAPI`/job_templates/101/`, { statusCode: 403, body: {} });
    cy.intercept('GET', awxAPI`/job_templates/?*`, { count: 1, results: [templates[0]] }).as('one');
    mount({ id: 101, name: 'Second template', description: '', unified_job_type: 'job' });
    cy.wait('@one');
    // the only template of the list does not take the place of the saved one
    cy.get(field).should('contain.text', 'Second template');
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="wizard-nav-item-nodePromptsStep"] button').should(
      'have.class',
      'pf-m-current'
    );
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="wizard-section-review"]').should('contain.text', 'Second template');
  });

  it('keeps the days of a management job', () => {
    const jobs = [
      { id: 400, name: 'Cleanup jobs', type: 'system_job_template', job_type: 'cleanup_jobs' },
      { id: 401, name: 'Cleanup sessions', type: 'system_job_template', job_type: 'x' },
    ];
    cy.intercept('GET', awxAPI`/system_job_templates/*`, { count: 2, results: jobs });
    cy.intercept('GET', awxAPI`/system_job_templates/400/`, jobs[0]);
    mount({ id: 400, name: 'Cleanup jobs', description: '', unified_job_type: 'system_job' });
    cy.get('[data-cy="node-days-to-keep"]').clear();
    cy.get('[data-cy="node-days-to-keep"]').type('45');
    cy.clickButton(/^Next$/);
    cy.get('[data-cy="wizard-section-review"]').should('contain.text', 'days: 45');
  });

  it('empties the field when another type is chosen', () => {
    mount({ id: 101, name: 'Second template', description: '', unified_job_type: 'job' });
    cy.wait('@templates');
    cy.get(field).should('contain.text', 'Second template');
    cy.selectDropdownOptionByResourceName('node-type', 'Workflow Job Template');
    cy.wait('@workflows');
    cy.get(field).should('contain.text', 'Select a workflow job template');
  });
});
