import { SWRConfig } from 'swr';
import { CreateLoginMethodMap, EditLoginMethodMap } from './LoginMethodMapForm';

describe('LoginMethodMapForm', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/v2/authenticators/2/', { fixture: 'authenticator_entra.json' });
    cy.intercept('GET', '/api/v2/authenticators/1/', { fixture: 'authenticator_okta.json' });
  });

  it('creates a team mapping triggered by groups, with the Entra warning about GUIDs', () => {
    cy.intercept('POST', '/api/v2/authenticator_maps/', { statusCode: 201, body: { id: 9 } }).as(
      'post'
    );
    cy.mount(<CreateLoginMethodMap />, {
      path: '/:id/mappings/create',
      initialEntries: ['/2/mappings/create'],
    });
    cy.get('[data-cy="entra-groups-warning"]')
      .should('contain', 'Microsoft Entra ID sends group IDs, not names')
      .and('contain', 'GUIDs');
    cy.get('#name').type('operators');
    cy.get('#team').type('Operators');
    cy.get('#organization').type('Default');
    cy.get('#role').type('Team Member');
    cy.get('#has-or').type(
      '3f2504e0-4f89-11d3-9a0c-0305e82c3301{enter}b2c3d4e5-0000-4000-8000-000000000000'
    );
    cy.contains('button', 'Create mapping').click();
    cy.wait('@post')
      .its('request.body')
      .should('deep.equal', {
        name: 'operators',
        authenticator: 2,
        map_type: 'team',
        revoke: true,
        triggers: {
          groups: {
            has_or: [
              '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
              'b2c3d4e5-0000-4000-8000-000000000000',
            ],
          },
        },
        role: 'Team Member',
        organization: 'Default',
        team: 'Operators',
      });
  });

  it('does not show the Entra warning for Okta and names the groups claim', () => {
    cy.mount(<CreateLoginMethodMap />, {
      path: '/:id/mappings/create',
      initialEntries: ['/1/mappings/create'],
    });
    cy.get('[data-cy="entra-groups-warning"]').should('not.exist');
    cy.contains('The groups come from the claim "groups" of this login method.');
  });

  it('refuses a groups trigger without groups', () => {
    cy.mount(<CreateLoginMethodMap />, {
      path: '/:id/mappings/create',
      initialEntries: ['/1/mappings/create'],
    });
    cy.get('#name').type('admins');
    cy.get('#team').type('T');
    cy.get('#organization').type('Default');
    cy.get('#role').type('Team Member');
    cy.contains('button', 'Create mapping').click();
    cy.contains('Enter at least one group.');
  });

  it('builds attribute triggers with several rows', () => {
    cy.intercept('POST', '/api/v2/authenticator_maps/', { statusCode: 201, body: { id: 9 } }).as(
      'post'
    );
    cy.mount(<CreateLoginMethodMap />, {
      path: '/:id/mappings/create',
      initialEntries: ['/1/mappings/create'],
    });
    cy.get('#name').type('it staff');
    cy.get('#team').type('IT');
    cy.get('#organization').type('Default');
    cy.get('#role').type('Team Member');
    cy.get('#trigger-kind').click();
    cy.contains('[role="option"]', 'have certain attributes (claims)').click();
    cy.get('#attributes-0-claim').type('department');
    cy.get('#attributes-0-value').type('IT');
    cy.contains('button', 'Add attribute').click();
    cy.get('#attributes-1-claim').type('email');
    cy.get('#attributes-1-operator').click();
    cy.contains('[role="option"]', 'ends with').click();
    cy.get('#attributes-1-value').type('@example.org');
    cy.contains('button', 'Create mapping').click();
    cy.wait('@post')
      .its('request.body.triggers')
      .should('deep.equal', {
        attributes: {
          join_condition: 'or',
          department: { equals: 'IT' },
          email: { ends_with: '@example.org' },
        },
      });
  });

  it('shows an existing mapping', () => {
    cy.intercept('GET', '/api/v2/authenticator_maps/1/', {
      body: {
        id: 1,
        name: 'admins',
        authenticator: 2,
        map_type: 'is_superuser',
        role: null,
        organization: null,
        team: null,
        revoke: true,
        order: 1,
        triggers: { groups: { has_or: ['3f2504e0-4f89-11d3-9a0c-0305e82c3301'] } },
      },
    });
    cy.mount(<EditLoginMethodMap />, {
      path: '/:id/mappings/:mapId/edit',
      initialEntries: ['/2/mappings/1/edit'],
    });
    cy.get('#name').should('have.value', 'admins');
    cy.get('#has-or').should('have.value', '3f2504e0-4f89-11d3-9a0c-0305e82c3301');
    cy.get('#order').should('have.value', '1');
  });

  describe('a saved list of values ("is one of")', () => {
    beforeEach(() => {
      cy.intercept('GET', '/api/v2/authenticator_maps/1/', {
        body: {
          id: 1,
          name: 'staff',
          authenticator: 2,
          map_type: 'is_superuser',
          role: null,
          organization: null,
          team: null,
          revoke: true,
          order: 1,
          triggers: { attributes: { department: { in: ['admin', 'staff, lead'] } } },
        },
      });
      cy.intercept('PATCH', '/api/v2/authenticator_maps/1/', { body: { id: 1 } }).as('patch');
      cy.mount(
        // a fresh cache: another test has another mapping at this address
        <SWRConfig value={{ provider: () => new Map() }}>
          <EditLoginMethodMap />
        </SWRConfig>,
        { path: '/:id/mappings/:mapId/edit', initialEntries: ['/2/mappings/1/edit'] }
      );
      cy.get('#attributes-0-value').should('have.value', 'admin\nstaff, lead');
    });

    it('stays a list when the user changes it', () => {
      cy.get('#attributes-0-value').type('er{enter}guest');
      cy.get('button[type="submit"]').click();
      cy.wait('@patch')
        .its('request.body.triggers')
        .should('deep.equal', {
          attributes: { department: { in: ['admin', 'staff, leader', 'guest'] } },
        });
    });

    it('is not merged into one value for another condition', () => {
      cy.get('#attributes-0-operator').click();
      cy.contains('[role="option"]', 'equals').click();
      cy.get('button[type="submit"]').click();
      cy.contains('Enter one value, or choose "is one of" for a list.');
      cy.get('@patch.all').should('have.length', 0);
      cy.get('#attributes-0-value').clear();
      cy.get('#attributes-0-value').type('admin');
      cy.get('button[type="submit"]').click();
      cy.wait('@patch')
        .its('request.body.triggers')
        .should('deep.equal', { attributes: { department: { equals: 'admin' } } });
    });
  });
});
