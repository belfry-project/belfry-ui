import { Visualization, VisualizationProvider } from '@patternfly/react-topology';
import { ViewOptionsProvider } from '../ViewOptionsProvider';
import { GraphNode } from '../types';
import { NodeEditWizard } from './NodeEditWizard';

/**
 * An earlier version saved the text "[object Object]" as job tags of a node. The user has to see
 * that this must be corrected, and cannot go on with it.
 */
const template = { id: 100, name: 'JT', description: '', unified_job_type: 'job' };
const launch = {
  ask_tags_on_launch: true,
  ask_skip_tags_on_launch: true,
  survey_enabled: false,
  can_start_without_user_input: true,
  defaults: {
    job_tags: '',
    skip_tags: '',
    limit: '',
    inventory: { id: 1, name: 'inv' },
    extra_vars: '',
    credentials: [],
    labels: [],
    instance_groups: [],
  },
};

function mountNode(jobTags: string, skipTags: string) {
  const viz = new Visualization();
  viz.fromModel(
    {
      graph: { id: 'g', type: 'graph' },
      nodes: [
        {
          id: '55',
          type: 'node',
          label: 'n55',
          width: 10,
          height: 10,
          data: {
            resource: {
              id: 55,
              identifier: 'ident55',
              all_parents_must_converge: false,
              extra_data: {},
              always_nodes: [],
              success_nodes: [],
              failure_nodes: [],
              job_tags: jobTags,
              skip_tags: skipTags,
              summary_fields: { unified_job_template: template },
            },
          },
        },
      ],
      edges: [],
    },
    false
  );
  cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
  cy.intercept('GET', '/api/v2/job_templates/100/launch/', launch);
  cy.intercept('GET', '/api/v2/job_templates/100/', template);
  cy.intercept('GET', '/api/v2/job_templates/*', { count: 1, results: [template] });
  cy.mount(
    <VisualizationProvider controller={viz}>
      <ViewOptionsProvider>
        <NodeEditWizard node={viz.getNodeById('55') as GraphNode} />
      </ViewOptionsProvider>
    </VisualizationProvider>
  );
}

describe('NodeEditWizard tags', () => {
  it('shows that job tags holding [object Object] must be corrected', () => {
    mountNode('[object Object],[object Object]', 'slow');
    cy.wait(1500);
    cy.clickButton(/^Next$/);
    cy.wait(1000);
    cy.clickButton(/^Next$/);
    cy.contains('which an earlier version saved by mistake').should('be.visible');
    cy.get('[data-cy="wizard-nav"]').contains('Review').should('not.have.class', 'pf-m-current');
  });

  it('shows that skip tags holding [object Object] must be corrected', () => {
    mountNode('deploy', '[object Object]');
    cy.wait(1500);
    cy.clickButton(/^Next$/);
    cy.wait(1000);
    cy.clickButton(/^Next$/);
    cy.contains('which an earlier version saved by mistake').should('be.visible');
  });

  it('does not complain about normal tags', () => {
    mountNode('deploy,web', 'slow');
    cy.wait(1500);
    cy.clickButton(/^Next$/);
    cy.wait(1000);
    cy.clickButton(/^Next$/);
    cy.contains('which an earlier version saved by mistake').should('not.exist');
    cy.get('[data-cy="wizard-nav"] .pf-m-current').should('contain.text', 'Review');
  });
});
