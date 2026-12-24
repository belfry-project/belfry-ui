import { LoginMethods } from './LoginMethods';

describe('LoginMethods', () => {
  it('lists the login methods with type, enabled and order', () => {
    cy.intercept('GET', '/api/v2/authenticators/*', { fixture: 'authenticators.json' });
    cy.mount(<LoginMethods />, { path: '/login-methods', initialEntries: ['/login-methods'] });
    cy.verifyPageTitle('Login methods');
    cy.get('tbody tr').should('have.length', 3);
    cy.contains('tr', 'Okta').should('contain', 'Okta').and('contain', '1');
    cy.contains('tr', 'Company Entra ID').should('contain', 'Microsoft Entra ID');
    cy.contains('tr', 'Keycloak').should('contain', 'OpenID Connect (generic)');
    cy.get('[data-cy="enabled-1"]').should('be.checked');
    cy.get('[data-cy="enabled-3"]').should('not.be.checked');
  });

  it('turns a login method off with only the enabled flag', () => {
    cy.intercept('GET', '/api/v2/authenticators/*', { fixture: 'authenticators.json' });
    cy.intercept('PATCH', '/api/v2/authenticators/1/', { statusCode: 200, body: {} }).as('patch');
    cy.mount(<LoginMethods />, { path: '/login-methods', initialEntries: ['/login-methods'] });
    cy.get('[data-cy="enabled-1"]').click({ force: true });
    cy.wait('@patch').its('request.body').should('deep.equal', { enabled: false });
  });

  it('shows the answer of the API when a login method can not be turned off', () => {
    cy.intercept('GET', '/api/v2/authenticators/*', { fixture: 'authenticators.json' });
    cy.intercept('PATCH', '/api/v2/authenticators/1/', {
      statusCode: 400,
      body: { enabled: ['Local login is off: the last enabled login method can not be disabled.'] },
    });
    cy.mount(<LoginMethods />, { path: '/login-methods', initialEntries: ['/login-methods'] });
    cy.get('[data-cy="enabled-1"]').click({ force: true });
    cy.contains('Could not turn off Okta');
    cy.contains('the last enabled login method can not be disabled');
  });

  it('has an empty state that explains the local login', () => {
    cy.intercept('GET', '/api/v2/authenticators/*', {
      body: { count: 0, next: null, previous: null, results: [] },
    });
    cy.mount(<LoginMethods />, { path: '/login-methods', initialEntries: ['/login-methods'] });
    cy.contains('No login methods yet.');
    cy.contains('Users log in with a local username and password.');
    cy.contains('button', 'Create login method');
  });

  it('shows an error when the list can not be loaded', () => {
    cy.intercept('GET', '/api/v2/authenticators/*', { statusCode: 500 });
    cy.mount(<LoginMethods />, { path: '/login-methods', initialEntries: ['/login-methods'] });
    cy.contains('Error loading login methods');
  });

  describe('delete', () => {
    beforeEach(() => {
      cy.intercept('GET', '/api/v2/authenticators/*', { fixture: 'authenticators.json' });
    });

    it('says how many users are linked', () => {
      cy.intercept('GET', '/api/v2/users/?authenticator_users__provider__id=2*', {
        body: { count: 7, next: null, previous: null, results: [] },
      });
      cy.intercept('GET', '/api/v2/settings/authentication/', { DISABLE_LOCAL_AUTH: false });
      cy.intercept('DELETE', '/api/v2/authenticators/2/', { statusCode: 204 }).as('delete');
      cy.mount(<LoginMethods />, { path: '/login-methods', initialEntries: ['/login-methods'] });
      cy.contains('tr', 'Company Entra ID').within(() => {
        cy.get('[data-cy="actions-dropdown"]').click();
      });
      cy.contains('button', 'Delete login method').click();
      cy.get('[role="dialog"]').within(() => {
        cy.contains('Company Entra ID: 7 users are linked to it.');
        cy.contains('can no longer log in with it');
        cy.get('#confirm').click();
        cy.get('#submit').click();
      });
      cy.wait('@delete');
    });

    it('warns when the last method is removed while local login is off', () => {
      cy.intercept('GET', '/api/v2/authenticators/?enabled=true*', {
        body: {
          count: 1,
          next: null,
          previous: null,
          results: [{ id: 2, name: 'Company Entra ID', type: 'x', enabled: true, order: 2 }],
        },
      });
      cy.intercept('GET', '/api/v2/users/?authenticator_users__provider__id=2*', {
        body: { count: 0, next: null, previous: null, results: [] },
      });
      cy.intercept('GET', '/api/v2/settings/authentication/', { DISABLE_LOCAL_AUTH: true });
      cy.mount(<LoginMethods />, { path: '/login-methods', initialEntries: ['/login-methods'] });
      cy.contains('tr', 'Company Entra ID').within(() => {
        cy.get('[data-cy="actions-dropdown"]').click();
      });
      cy.contains('button', 'Delete login method').click();
      cy.get('[role="dialog"]').contains('Local login is turned off and this removes the last');
    });
  });
});
