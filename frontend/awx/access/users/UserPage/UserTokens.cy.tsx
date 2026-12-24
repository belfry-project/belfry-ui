import { UserTokens } from './UserTokens';

describe('UserTokens', () => {
  beforeEach(() => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/users/*/tokens/*', hostname: 'localhost' },
      { fixture: 'userTokens.json' }
    );
    cy.intercept(
      { method: 'OPTIONS', url: '/api/v2/users/*/tokens/' },
      { fixture: 'userTokens_options.json' }
    );
  });

  it('lists the own tokens with access, status, expiry and last use', () => {
    cy.mount(<UserTokens />, { path: '/users/:id/tokens', initialEntries: ['/users/20/tokens'] });
    cy.get('div.pf-v5-c-toolbar').within(() => {
      cy.contains('Create token').should('be.visible');
    });
    cy.get('table.page-table').within(() => {
      cy.contains('th', 'Description');
      cy.contains('th', 'Access');
      cy.contains('th', 'Status');
      cy.contains('th', 'Expires');
      cy.contains('th', 'Last used');
      cy.get('tbody>tr').should('have.length', 3);
      cy.contains('tr', 'CI pipeline').should('contain', 'Read and write').and('contain', 'Active');
      cy.contains('tr', 'Grafana read only').should('contain', 'Read only').and('contain', 'Never');
      cy.contains('tr', 'Old laptop').should('contain', 'Expired');
    });
    cy.get('[data-cy="other-user-tokens"]').should('not.exist');
    cy.get('[data-cy="external-user-token-notice"]').should('not.exist');
  });

  it('lets a user revoke a token after confirming', () => {
    cy.intercept('DELETE', '/api/v2/tokens/2/', { statusCode: 204 }).as('revoke');
    cy.mount(<UserTokens />, { path: '/users/:id/tokens', initialEntries: ['/users/20/tokens'] });
    cy.contains('tr', 'Grafana read only').within(() => {
      cy.get('[data-cy="revoke-token"]').click();
    });
    cy.get('[role="dialog"]').within(() => {
      cy.contains('stops working at once');
      cy.get('#confirm').click();
      cy.get('#submit').click();
    });
    cy.wait('@revoke');
  });
});

describe('UserTokens of external users', () => {
  it('shows the notice for a user of an external login method', () => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/users/*/tokens/*' },
      { fixture: 'userTokens.json' }
    );
    cy.intercept(
      { method: 'OPTIONS', url: '/api/v2/users/*/tokens/' },
      { fixture: 'userTokens_options.json' }
    );
    cy.mount(
      <UserTokens />,
      { path: '/users/:id/tokens', initialEntries: ['/users/20/tokens'] },
      'activeUserExternal.json'
    );
    cy.get('[data-cy="external-user-token-notice"]')
      .should('contain', 'You log in through an external login method')
      .and('contain', 'local service account');
  });
});

describe('UserTokens of another user', () => {
  it('shows them to a superuser, who can revoke but not create', () => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/users/*/tokens/*' },
      { fixture: 'userTokens.json' }
    );
    cy.intercept(
      { method: 'OPTIONS', url: '/api/v2/users/*/tokens/' },
      { fixture: 'userTokens_options.json' }
    );
    cy.mount(<UserTokens />, { path: '/users/:id/tokens', initialEntries: ['/users/99/tokens'] });
    cy.get('[data-cy="other-user-tokens"]').should('contain', 'tokens of another user');
    cy.get('table.page-table tbody>tr').should('have.length', 3);
    cy.contains('Create token').should('not.exist');
    cy.get('[data-cy="revoke-token"]').should('exist');
  });

  it('does not show them to a user who is not a superuser', () => {
    const getTokens = cy.spy().as('getTokens');
    cy.intercept({ method: 'GET', url: '/api/v2/users/*/tokens/*' }, (req) => {
      getTokens();
      req.reply({ fixture: 'userTokens.json' });
    });
    cy.mount(
      <UserTokens />,
      { path: '/users/:id/tokens', initialEntries: ['/users/99/tokens'] },
      'awxUser.json'
    );
    cy.contains('API tokens').should('not.exist');
    cy.get('@getTokens').should('not.have.been.called');
  });
});
