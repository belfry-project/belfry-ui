import { CreateUserToken } from './UserTokenForm';

describe('CreateUserToken', () => {
  it('renders the form with description and access, without application', () => {
    cy.mount(<CreateUserToken onSuccessfulCreate={cy.spy()} />, {
      path: '/users/:id/tokens/create',
      initialEntries: ['/users/20/tokens/create'],
    });
    cy.contains('Create API token');
    cy.get('[data-cy="application-form-group"]').should('not.exist');
    cy.get('[data-cy="description-form-group"]').within(() => {
      cy.contains('Description');
      cy.get('[data-cy="description"]')
        .should('have.attr', 'placeholder')
        .and('equal', 'Enter token description');
    });
    cy.get('[data-cy="scope-form-group"]').within(() => {
      cy.contains('Access');
      cy.contains('Select the access of the token');
      cy.get('.pf-v5-c-select__toggle').click();
      cy.contains('Read only');
      cy.contains('Read and write');
    });
    cy.get('[data-cy="external-user-token-notice"]').should('not.exist');
  });

  it('creates a read only token and hands the new token on', () => {
    const onCreate = cy.spy().as('onCreate');
    cy.fixture('userToken-pat.json').then((token: Record<string, unknown>) => {
      cy.intercept('POST', '/api/v2/tokens/', {
        statusCode: 201,
        body: { ...token, token: 'plain-token-value', scope: 'read' },
      }).as('create');
    });
    cy.mount(<CreateUserToken onSuccessfulCreate={onCreate} />, {
      path: '/users/:id/tokens/create',
      initialEntries: ['/users/20/tokens/create'],
    });
    cy.get('[data-cy="description"]').type('Grafana');
    cy.get('[data-cy="scope-form-group"] .pf-v5-c-select__toggle').click();
    cy.contains('[role="option"]', 'Read only').click();
    cy.contains('button', 'Create token').click();
    cy.wait('@create')
      .its('request.body')
      .should('deep.equal', { description: 'Grafana', scope: 'read' });
    cy.get('@onCreate').should('have.been.calledWithMatch', { token: 'plain-token-value' });
  });

  it('requires the access', () => {
    cy.mount(<CreateUserToken onSuccessfulCreate={cy.spy()} />, {
      path: '/users/:id/tokens/create',
      initialEntries: ['/users/20/tokens/create'],
    });
    cy.contains('button', 'Create token').click();
    cy.contains('Access is required');
  });

  it('shows the answer of the API when a user of an external login method may not create tokens', () => {
    cy.intercept('POST', '/api/v2/tokens/', {
      statusCode: 403,
      body: { detail: 'API tokens are not allowed for users of an external login method.' },
    });
    cy.mount(
      <CreateUserToken onSuccessfulCreate={cy.spy()} />,
      { path: '/users/:id/tokens/create', initialEntries: ['/users/20/tokens/create'] },
      'activeUserExternal.json'
    );
    cy.get('[data-cy="external-user-token-notice"]').should('be.visible');
    cy.get('[data-cy="scope-form-group"] .pf-v5-c-select__toggle').click();
    cy.contains('[role="option"]', 'Read and write').click();
    cy.contains('button', 'Create token').click();
    cy.contains('API tokens are not allowed for users of an external login method.');
  });
});
