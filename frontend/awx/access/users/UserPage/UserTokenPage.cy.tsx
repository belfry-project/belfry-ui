import { UserTokenPage } from './UserTokenPage';

describe('UserTokenPage', () => {
  beforeEach(() => {
    cy.intercept(
      { method: 'GET', url: '/api/v2/tokens/*', hostname: 'localhost' },
      { fixture: 'userToken-pat.json' }
    );
  });
  it('Renders page with label, breadcrumbs and revoke button on top', () => {
    cy.mount(<UserTokenPage />, {
      path: '/users/:id/tokens/:tokenid/details',
      initialEntries: ['/users/20/tokens/1/details'],
    });
    cy.get('[data-cy="page-title"]').contains('API token');
    cy.get('nav[aria-label="Breadcrumb"]').within(() => {
      cy.contains('API tokens');
      cy.contains('CI pipeline');
      cy.contains('Details');
    });
    cy.get('[data-cy="manage-view"]').get('[data-cy="revoke-token"]').contains('Revoke token');
  });
});
