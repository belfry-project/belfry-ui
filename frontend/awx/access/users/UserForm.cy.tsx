import { EditUser } from './UserForm';

describe('EditUser', () => {
  it('has a password field for a local user', () => {
    cy.fixture('awxUser.json').then((user: Record<string, unknown>) => {
      cy.intercept('GET', '/api/v2/users/17923/', { ...user, external_account: null });
    });
    cy.mount(<EditUser />, { path: '/users/:id/edit', initialEntries: ['/users/17923/edit'] });
    cy.get('#username').should('have.value', 'org-admin');
    cy.get('#password').should('exist');
    cy.get('#confirmpassword').should('exist');
    cy.get('[data-cy="external-account-alert"]').should('not.exist');
  });

  it('hides the password field for a user of an external login method', () => {
    cy.fixture('awxUser.json').then((user: Record<string, unknown>) => {
      cy.intercept('GET', '/api/v2/users/17923/', { ...user, external_account: 'okta' });
    });
    cy.mount(<EditUser />, { path: '/users/:id/edit', initialEntries: ['/users/17923/edit'] });
    cy.get('#username').should('have.value', 'org-admin');
    cy.get('#password').should('not.exist');
    cy.get('#confirmpassword').should('not.exist');
    cy.get('[data-cy="external-account-alert"]')
      .should('contain', 'The password is managed by Okta')
      .and('contain', 'remove the link');
  });
});
