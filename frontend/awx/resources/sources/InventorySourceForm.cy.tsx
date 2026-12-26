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

describe('Inventory source from a project: inventory file', () => {
  // The data of a source is cached by address, so every test uses its own source.
  let nextSourceId = 7500;
  const projectOne = {
    id: 6,
    name: 'Demo Project',
    description: '',
    status: 'successful',
    scm_type: 'git',
    allow_override: false,
  };
  const projectTwo = { ...projectOne, id: 7, name: 'Other Project' };

  function commonIntercepts(files: string[], otherFiles: string[] = ['other.ini']) {
    cy.intercept('GET', '/api/v2/inventories/4727/', {
      id: 4727,
      name: 'Inventory',
      type: 'inventory',
    });
    cy.intercept('OPTIONS', '/api/v2/inventory_sources/', {
      fixture: 'inventory_source_options.json',
    });
    cy.intercept('GET', '/api/v2/projects/6/inventories/', files).as('files');
    cy.intercept('GET', '/api/v2/projects/7/inventories/', otherFiles);
    cy.intercept('GET', '/api/v2/projects/?page_size=200', {
      count: 2,
      results: [projectOne, projectTwo],
    });
    cy.intercept('GET', '/api/v2/execution_environments/*', { count: 0, results: [] });
    cy.intercept('GET', '/api/v2/credentials/*', { count: 0, results: [] });
  }

  function mountEdit(sourcePath: string, files: string[] = ['inventories/hosts', 'x.ini']) {
    const sourceId = nextSourceId++;
    commonIntercepts(files);
    cy.fixture('inventory_source.json').then((fixture: InventorySource) => {
      const source = { ...fixture, id: sourceId, source_path: sourcePath };
      cy.intercept('GET', `/api/v2/inventory_sources/${sourceId}/`, source);
      cy.intercept('PATCH', `/api/v2/inventory_sources/${sourceId}/`, source).as('save');
      cy.mount(<EditInventorySource />, {
        path: '/inventories/:id/sources/:source_id/edit',
        initialEntries: [`/inventories/4727/sources/${sourceId}/edit`],
      });
    });
    cy.wait('@files');
    cy.contains('Inventory file').should('be.visible');
  }

  function mountCreate(files: string[] = ['inventories/hosts', 'x.ini']) {
    commonIntercepts(files);
    cy.intercept('POST', '/api/v2/inventory_sources/', { id: 9, inventory: 4727 }).as('save');
    cy.mount(<CreateInventorySource />, {
      path: '/inventories/:id/sources/create',
      initialEntries: ['/inventories/4727/sources/create'],
    });
    cy.get('[data-cy="name"]').type('Source name');
    cy.selectDropdownOptionByResourceName('source_control_type', 'Sourced from a Project');
    cy.get('#project').click();
    cy.contains('button', 'Demo Project').click();
    cy.wait('@files');
  }

  const fileInput = () => cy.get('#inventory-form-group input');
  const openList = () => cy.get('#inventory-form-group button').last().click();
  const save = (text: RegExp) => cy.clickButton(text);
  const saved = () => cy.wait('@save').its('request.body');
  const pathError = 'Enter a path inside the project, relative to its root.';

  describe('typed path that is not confirmed', () => {
    const cases = [
      { typed: 'c/d.yml', result: 'c/d.yml', why: 'keeps a path that is not a part of any choice' },
      {
        typed: 'x.i',
        result: 'inventories/hosts',
        why: 'ignores a text that only filters the list',
      },
      { typed: 'c/d.yml{esc}', result: 'inventories/hosts', why: 'ignores the text after Escape' },
    ];
    cases.forEach(({ typed, result, why }) =>
      it(why, () => {
        mountEdit('inventories/hosts');
        fileInput().click();
        fileInput().clear();
        fileInput().type(typed);
        cy.get('[data-cy="description"]').click();
        fileInput().should('have.value', result);
        save(/^Save source$/);
        saved().should('include', { source_path: result });
      })
    );
  });

  describe('edit', () => {
    it('saves a YAML file chosen from the list', () => {
      mountEdit('inventories/hosts', ['inventories/hosts', 'inventories/azure_rm.yml']);
      openList();
      cy.contains('button', 'inventories/azure_rm.yml').click();
      save(/^Save source$/);
      saved().should('include', { source_path: 'inventories/azure_rm.yml' });
    });

    it('saves a typed path', () => {
      mountEdit('inventories/hosts');
      fileInput().clear().type('  deploy/aws_ec2.yml  ');
      cy.contains('button', /^Use ".*deploy\/aws_ec2.yml.*"$/).click();
      save(/^Save source$/);
      saved().should('include', { source_path: 'deploy/aws_ec2.yml' });
    });

    it('saves the root when it is chosen from the list', () => {
      mountEdit('inventories/hosts');
      openList();
      cy.contains('button', '/ (project root)').click();
      save(/^Save source$/);
      saved().should('include', { source_path: '' });
    });

    it('saves the root when a slash is typed', () => {
      mountEdit('inventories/hosts');
      fileInput().clear().type('/');
      cy.contains('button', 'Use "/"').click();
      save(/^Save source$/);
      saved().should('include', { source_path: '' });
    });

    it('shows a saved root and saves it again', () => {
      mountEdit('');
      fileInput().should('have.value', '/ (project root)');
      cy.get('[data-cy="description"]').type('changed');
      save(/^Save source$/);
      saved().should('include', { source_path: '' });
    });

    it('opens the old text for the root as the root and saves an empty path', () => {
      mountEdit('/ (project root)');
      fileInput().should('have.value', '/ (project root)');
      cy.get('[data-cy="description"]').type('changed');
      save(/^Save source$/);
      saved().should('include', { source_path: '' });
    });

    it('refuses a path that starts with a slash', () => {
      mountEdit('inventories/hosts');
      fileInput().clear().type('/etc/hosts');
      cy.contains('button', 'Use "/etc/hosts"').click();
      save(/^Save source$/);
      cy.contains(pathError);
      cy.get('@save.all').should('have.length', 0);
    });

    it('refuses a path with a .. segment', () => {
      mountEdit('inventories/hosts');
      fileInput().clear().type('a/../../b.yml');
      cy.contains('button', 'Use "a/../../b.yml"').click();
      save(/^Save source$/);
      cy.contains(pathError);
      cy.get('@save.all').should('have.length', 0);
    });

    it('saves a saved absolute path that is not changed', () => {
      mountEdit('/etc/hosts');
      fileInput().should('have.value', '/etc/hosts');
      cy.get('[data-cy="description"]').type('changed');
      save(/^Save source$/);
      saved().should('include', { source_path: '/etc/hosts' });
    });

    it('keeps a saved value that is not in the list', () => {
      mountEdit('old/azure_rm.yml');
      fileInput().should('have.value', 'old/azure_rm.yml');
      cy.get('[data-cy="description"]').type('changed');
      save(/^Save source$/);
      saved().should('include', { source_path: 'old/azure_rm.yml' });
    });

    it('empties the value when another project is chosen', () => {
      mountEdit('old/azure_rm.yml');
      cy.get('#project').click();
      cy.contains('button', 'Other Project').click();
      save(/^Save source$/);
      cy.contains('Inventory file is required.');
      cy.get('@save.all').should('have.length', 0);
    });
  });

  describe('create', () => {
    it('saves a YAML file chosen from the list', () => {
      mountCreate(['inventories/hosts', 'inventories/azure_rm.yml']);
      openList();
      cy.contains('button', 'inventories/azure_rm.yml').click();
      save(/^Create source$/);
      saved().should('include', { source_path: 'inventories/azure_rm.yml' });
    });

    it('saves a typed path', () => {
      mountCreate();
      fileInput().type('deploy/aws_ec2.yml');
      cy.contains('button', 'Use "deploy/aws_ec2.yml"').click();
      save(/^Create source$/);
      saved().should('include', { source_path: 'deploy/aws_ec2.yml' });
    });

    it('saves the root when it is chosen from the list', () => {
      mountCreate();
      openList();
      cy.contains('button', '/ (project root)').click();
      save(/^Create source$/);
      saved().should('include', { source_path: '' });
    });

    it('refuses a path that starts with a slash and a .. segment', () => {
      mountCreate();
      fileInput().type('/etc/hosts');
      cy.contains('button', 'Use "/etc/hosts"').click();
      save(/^Create source$/);
      cy.contains(pathError);
      fileInput().clear().type('../x.yml');
      cy.contains('button', 'Use "../x.yml"').click();
      save(/^Create source$/);
      cy.contains(pathError);
      cy.get('@save.all').should('have.length', 0);
    });

    it('does not fill in a value by itself', () => {
      mountCreate(['inventories/hosts']);
      fileInput().should('have.value', '');
    });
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
