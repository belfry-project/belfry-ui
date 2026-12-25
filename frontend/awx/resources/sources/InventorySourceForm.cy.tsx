import { InventorySource, InventorySourceForm } from '../../interfaces/InventorySource';
import { CreateInventorySource, EditInventorySource, getScmBranch } from './InventorySourceForm';

describe('CreateInventorySource', () => {
  it('renders create new source page', () => {
    cy.mount(<CreateInventorySource />);
    cy.contains('Create source');
  });

  it('disables save button when name is empty', () => {
    cy.mount(<CreateInventorySource />);
    cy.get('[data-cy="Submit"]').click();
    cy.contains('Name is required.');
    cy.get('[data-cy="Submit"]').should('have.class', 'pf-m-danger');
  });
});

describe('Inventory source from a project: source control branch', () => {
  const sourceFixture = (allowOverride: boolean, scmBranch: string) =>
    cy.fixture('inventory_source.json').then((source: InventorySource) => ({
      ...source,
      source_path: 'inventories/hosts',
      scm_branch: scmBranch,
      summary_fields: {
        ...source.summary_fields,
        source_project: {
          ...source.summary_fields.source_project,
          allow_override: allowOverride,
        },
      },
    }));

  // The data of a source is cached by address, so every test uses its own source.
  let nextSourceId = 7000;

  function mountEdit(allowOverride: boolean, scmBranch: string) {
    const sourceId = nextSourceId++;
    sourceFixture(allowOverride, scmBranch).then((source) => {
      cy.intercept('GET', `/api/v2/inventory_sources/${sourceId}/`, { ...source, id: sourceId });
      cy.intercept('GET', '/api/v2/inventories/4727/', {
        id: 4727,
        name: 'Inventory',
        type: 'inventory',
      });
      cy.intercept('OPTIONS', '/api/v2/inventory_sources/', {
        fixture: 'inventory_source_options.json',
      });
      cy.intercept('GET', '/api/v2/projects/6/inventories/', ['inventories/hosts']);
      cy.intercept('GET', '/api/v2/execution_environments/*', { count: 0, results: [] });
      cy.intercept('GET', '/api/v2/credentials/*', { count: 0, results: [] });
      cy.intercept('PATCH', `/api/v2/inventory_sources/${sourceId}/`, {
        ...source,
        id: sourceId,
      }).as('patchSource');
      cy.mount(<EditInventorySource />, {
        path: '/inventories/:id/sources/:source_id/edit',
        initialEntries: [`/inventories/4727/sources/${sourceId}/edit`],
      });
    });
  }

  it('shows the field when the project allows to override the branch', () => {
    mountEdit(true, 'feature-1');
    cy.get('[data-cy="scm-branch"]').should('have.value', 'feature-1');
  });

  it('does not show the field when the project does not allow to override the branch', () => {
    mountEdit(false, '');
    cy.contains('Inventory file').should('be.visible');
    cy.get('[data-cy="scm-branch"]').should('not.exist');
  });

  it('saves a branch, tag or commit', () => {
    mountEdit(true, '');
    cy.get('[data-cy="scm-branch"]').type('v1.2.3');
    cy.clickButton(/^Save source$/);
    cy.wait('@patchSource')
      .its('request.body')
      .should('include', { scm_branch: 'v1.2.3', source: 'scm' });
  });

  it('keeps the value when the source is saved without touching the field', () => {
    mountEdit(true, 'release/2.0');
    cy.get('[data-cy="scm-branch"]').should('have.value', 'release/2.0');
    cy.get('[data-cy="description"]').type('changed');
    cy.clickButton(/^Save source$/);
    cy.wait('@patchSource').its('request.body').should('include', { scm_branch: 'release/2.0' });
  });

  it('sends an empty branch when the project does not allow to override it', () => {
    mountEdit(false, '');
    cy.get('[data-cy="description"]').type('changed');
    cy.clickButton(/^Save source$/);
    cy.wait('@patchSource').its('request.body').should('include', { scm_branch: '' });
  });
});

describe('getScmBranch', () => {
  const project = {
    id: 1,
    name: 'p',
    description: '',
    scm_type: 'git',
    status: 'successful',
    allow_override: true,
  };

  it('returns the value for a source from a project that allows override', () => {
    const values = { source: 'scm', source_project: project, scm_branch: 'dev' };
    expect(getScmBranch(values as unknown as InventorySourceForm)).to.equal('dev');
  });

  it('returns an empty value when the project does not allow override', () => {
    const values = {
      source: 'scm',
      source_project: { ...project, allow_override: false },
      scm_branch: 'dev',
    };
    expect(getScmBranch(values as unknown as InventorySourceForm)).to.equal('');
  });

  it('returns an empty value for a source that is not from a project', () => {
    const values = { source: 'ec2', source_project: project, scm_branch: 'dev' };
    expect(getScmBranch(values as unknown as InventorySourceForm)).to.equal('');
  });
});
