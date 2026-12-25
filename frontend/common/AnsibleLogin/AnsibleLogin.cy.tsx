import { AnsibleLogin } from './AnsibleLogin';

const ssos = [
  {
    name: 'Okta',
    login_url: '/api/social/login/c2fb6cab-7eb2-4657-9a49-70baf079c396/',
    type: 'okta',
  },
  { name: 'Company Entra', login_url: '/api/social/login/8a1d/', type: 'entra_id' },
];

describe('AnsibleLogin', () => {
  it('shows the generic text when auth_failed has no known code', () => {
    cy.mount(<AnsibleLogin loginApiUrl="/login" brandImgAlt="" onSuccess={() => {}} />, {
      path: '/',
      initialEntries: ['?auth_failed'],
    });
    cy.get('[data-cy="auth-failed"]').should('contain', 'The login was refused');
  });

  const codes: Record<string, string> = {
    authenticator_disabled: 'This login method is turned off',
    invalid_token: 'could not be accepted',
    invalid_state: 'took too long or was interrupted',
    canceled: 'canceled at the identity provider',
    wrong_tenant: 'does not belong to the Microsoft Entra ID tenant',
    groups_overage: 'too many groups',
    inactive_user: 'This account is disabled',
    access_denied: 'You are not allowed to log in',
    identity_changed: 'changed since you last logged in',
    roles_failed: 'access rights could not be updated',
    provider_unavailable: 'could not be reached',
    provider_misconfigured: 'does not match the settings',
    no_stable_identifier: 'did not send a stable user identifier',
    site_url_misconfigured: 'not set up for logins yet',
    federated_token_unavailable: 'check its federated credential',
    account_conflict: 'could not be created',
    login_refused: 'The login was refused',
    some_future_code: 'The login was refused',
  };
  for (const [code, text] of Object.entries(codes)) {
    it(`shows a text for auth_failed=${code}`, () => {
      cy.mount(<AnsibleLogin loginApiUrl="/login" brandImgAlt="" onSuccess={() => {}} />, {
        path: '/',
        initialEntries: [`?auth_failed=${code}`],
      });
      cy.get('[data-cy="auth-failed"]').should('contain', text);
      cy.get('#pf-login-username-id').should('not.have.attr', 'aria-invalid', 'true');
      cy.get('.pf-m-error').should('not.exist');
    });
  }

  it('shows a button per login method, keeps the local form and hands on next', () => {
    cy.mount(
      <AnsibleLogin loginApiUrl="/login" brandImgAlt="" onSuccess={() => {}} authOptions={ssos} />,
      { path: '/', initialEntries: ['/?next=/jobs/templates'] }
    );
    cy.get('#pf-login-username-id').should('be.visible');
    cy.get('#pf-login-password-id').should('be.visible');
    cy.get('[data-cy="social-auth-okta"]')
      .should('contain', 'Okta')
      .and(
        'have.attr',
        'href',
        '/api/social/login/c2fb6cab-7eb2-4657-9a49-70baf079c396/?next=%2Fjobs%2Ftemplates'
      );
    cy.get('[data-cy="social-auth-entra_id"]').should('contain', 'Company Entra');
  });

  it('shows a long login method name without breaking the layout', () => {
    cy.mount(
      <AnsibleLogin
        loginApiUrl="/login"
        brandImgAlt=""
        onSuccess={() => {}}
        authOptions={[
          {
            name: 'Contoso Corporation Global Workforce Identity Platform (Production, Europe)',
            login_url: '/x/',
            type: 'entra_id',
          },
        ]}
      />
    );
    cy.get('[data-cy="social-auth-entra_id"]').should('be.visible').and('contain', 'Contoso');
  });

  it('does not hand on a next that leaves the site', () => {
    cy.mount(
      <AnsibleLogin loginApiUrl="/login" brandImgAlt="" onSuccess={() => {}} authOptions={ssos} />,
      { path: '/', initialEntries: ['/?next=//evil.example.org'] }
    );
    cy.get('[data-cy="social-auth-okta"]').should(
      'have.attr',
      'href',
      '/api/social/login/c2fb6cab-7eb2-4657-9a49-70baf079c396/'
    );
  });

  it('shows no login-with section without login methods', () => {
    cy.mount(
      <AnsibleLogin loginApiUrl="/login" brandImgAlt="" onSuccess={() => {}} authOptions={[]} />
    );
    cy.get('[data-cy="social-auth-okta"]').should('not.exist');
    cy.contains('Log in with').should('not.exist');
    cy.get('#pf-login-username-id').should('be.visible');
  });

  it('stays on this site after the login when next leads to another address', () => {
    cy.intercept('GET', '/api/login/', { statusCode: 200, body: '' });
    cy.intercept('POST', '/api/login/', { statusCode: 200, body: '' }).as('login');
    const onSuccess = cy.stub().as('onSuccess');
    cy.mount(<AnsibleLogin loginApiUrl="/api/login/" brandImgAlt="" onSuccess={onSuccess} />, {
      path: '/',
      initialEntries: [`/?next=${encodeURIComponent('/\\evil.example.org')}`],
    });
    cy.get('#pf-login-username-id').type('user');
    cy.get('#pf-login-password-id').type('password');
    cy.get('button[type="submit"]').click();
    cy.wait('@login');
    cy.get('@onSuccess').should('have.been.calledOnce');
  });
});
