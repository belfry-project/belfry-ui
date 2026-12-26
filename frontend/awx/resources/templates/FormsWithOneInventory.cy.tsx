import jobTemplate from '../../../../cypress/fixtures/jobTemplateWithVariables.json';
import { EditWorkflowJobTemplate } from './WorkflowJobTemplateForm';
import { EditJobTemplate } from './TemplateForm';

/** A user who may see one inventory must not save it without choosing it. */
const inventory = { id: 8, name: 'The only inventory', type: 'inventory', kind: '' };

describe('Edit forms when the user sees one inventory', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
    cy.intercept('GET', '/api/v2/inventories/?*', { count: 1, results: [inventory] }).as('list');
    cy.intercept('GET', '/api/v2/labels/*', { fixture: 'labels.json' });
  });

  it('keeps a workflow without an inventory as it is', () => {
    cy.fixture('workflowJobTemplate.json').then((template: { summary_fields: object }) => {
      const summary_fields = { ...template.summary_fields, inventory: undefined };
      cy.intercept('GET', '/api/v2/workflow_job_templates/*/', {
        ...template,
        inventory: null,
        summary_fields,
      });
    });
    cy.intercept('PATCH', '/api/v2/workflow_job_templates/*/', { statusCode: 200, body: {} }).as(
      'save'
    );
    cy.mount(<EditWorkflowJobTemplate />, { path: '/:id/edit', initialEntries: ['/1/edit'] });
    cy.wait('@list');
    cy.get('#inventory-form-group input[type="text"]').should('have.value', '').and('be.enabled');
    cy.clickButton(/^Save workflow job template$/);
    cy.wait('@save').then(({ request }) => {
      expect((request.body as { inventory: unknown }).inventory).to.equal(null);
    });
  });

  it('keeps the inventory of a job template when "Prompt on launch" is switched', () => {
    cy.intercept('GET', '/api/v2/projects/*/playbooks/', ['site.yml']);
    const other = { id: 5, name: 'Another inventory', kind: '' };
    cy.intercept('GET', '/api/v2/job_templates/2/', {
      ...jobTemplate,
      inventory: 5,
      ask_inventory_on_launch: false,
      summary_fields: { ...jobTemplate.summary_fields, inventory: other },
    });
    cy.mount(<EditJobTemplate />, { path: '/:id', initialEntries: ['/2'] });
    cy.wait('@list');
    cy.get('#inventory-form-group input[type="text"]').should('have.value', 'Another inventory');
    cy.get('[data-cy="ask_inventory_on_launch"]').click();
    cy.get('#inventory-form-group input[type="text"]').should('have.value', 'Another inventory');
  });
});
