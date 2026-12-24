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
    cy.get('[role="alert"]').should('contain', 'The login was refused');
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
      cy.get('[role="alert"]').should('contain', text);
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
});
