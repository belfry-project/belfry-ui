import { SWRConfig } from 'swr';
import { AwxActiveUserContext } from '../common/useAwxActiveUser';
import { AwxLogin } from './AwxLogin';

function mountLogin(initialEntries = ['/']) {
  cy.mount(
    // a fresh cache for every test: the answer of ui_auth of an earlier test must not show up
    <SWRConfig value={{ provider: () => new Map() }}>
      <AwxActiveUserContext.Provider value={{ activeAwxUser: null }}>
        <AwxLogin>
          <div id="logged-in" />
        </AwxLogin>
      </AwxActiveUserContext.Provider>
    </SWRConfig>,
    { path: '/', initialEntries }
  );
}

describe('AwxLogin', () => {
  it('shows a button per login method next to the local form', () => {
    cy.intercept('GET', '/api/v2/ui_auth/', { fixture: 'ui_auth.json' }).as('uiAuth');
    mountLogin();
    cy.wait('@uiAuth');
    cy.get('#pf-login-username-id').should('be.visible');
    cy.get('#pf-login-password-id').should('be.visible');
    cy.get('[data-cy="social-auth-okta"]')
      .should('contain', 'Okta')
      .and('have.attr', 'href', '/api/social/login/c2fb6cab-7eb2-4657-9a49-70baf079c396/');
    cy.get('[data-cy="social-auth-entra_id"]')
      .should('contain', 'Company Entra ID')
      .and('have.attr', 'href', '/api/social/login/8a1d0000-0000-4000-8000-00000000aaaa/');
    cy.get('#logged-in').should('not.exist');
  });

  it('hands the next page to the login method', () => {
    cy.intercept('GET', '/api/v2/ui_auth/', { fixture: 'ui_auth.json' });
    mountLogin(['/?next=/execution/jobs']);
    cy.get('[data-cy="social-auth-okta"]').should(
      'have.attr',
      'href',
      '/api/social/login/c2fb6cab-7eb2-4657-9a49-70baf079c396/?next=%2Fexecution%2Fjobs'
    );
  });

  it('shows the text for a failed login with a login method', () => {
    cy.intercept('GET', '/api/v2/ui_auth/', { fixture: 'ui_auth.json' });
    mountLogin(['/?auth_failed=access_denied']);
    cy.get('[role="alert"]').should('contain', 'You are not allowed to log in');
    cy.get('#pf-login-username-id').should('be.visible');
  });

  it('keeps working with a backend that has no ui_auth endpoint', () => {
    cy.intercept('GET', '/api/v2/ui_auth/', { statusCode: 404, body: { detail: 'Not found.' } }).as(
      'uiAuth'
    );
    mountLogin();
    cy.wait('@uiAuth');
    cy.get('#pf-login-username-id').should('be.visible');
    cy.get('#pf-login-password-id').should('be.visible');
    cy.contains('Log in with').should('not.exist');
    cy.get('#logged-in').should('not.exist');
  });

  it('shows only the local form when no login method is set up', () => {
    cy.intercept('GET', '/api/v2/ui_auth/', {
      body: { passwords: [], ssos: [], show_login_form: false },
    });
    mountLogin();
    cy.get('#pf-login-username-id').should('be.visible');
    cy.contains('Log in with').should('not.exist');
  });

  it('does not ask for the old /api/v2/auth/ endpoint', () => {
    cy.intercept('GET', '/api/v2/ui_auth/', { fixture: 'ui_auth.json' });
    cy.intercept('GET', '/api/v2/auth/', cy.spy().as('oldAuth'));
    mountLogin();
    cy.get('#pf-login-username-id').should('be.visible');
    cy.get('@oldAuth').should('not.have.been.called');
  });
});
