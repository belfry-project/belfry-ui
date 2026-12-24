import { CreateLoginMethod, EditLoginMethod } from './LoginMethodForm';

type PatchBody = { name: string; configuration: Record<string, string> };

describe('CreateLoginMethod', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/v2/authenticator_plugins/', {
      fixture: 'authenticator_plugins.json',
    });
  });

  it('offers the types of login method from the plugin list', () => {
    cy.mount(<CreateLoginMethod />, { path: '/create', initialEntries: ['/create'] });
    cy.contains('Choose the type of identity provider');
    cy.get('[data-cy="type-okta"]').should('contain', 'Okta');
    cy.get('[data-cy="type-entra_id"]').should('contain', 'Microsoft Entra ID');
    cy.get('[data-cy="type-oidc"]').should('contain', 'OpenID Connect');
  });

  it('shows few fields for Microsoft Entra ID, the rest under advanced', () => {
    cy.mount(<CreateLoginMethod />, { path: '/create', initialEntries: ['/create?type=entra_id'] });
    cy.contains('Create Microsoft Entra ID login method');
    cy.get('#name').should('be.visible');
    cy.contains('label', 'Directory (tenant) ID').should('be.visible');
    cy.contains('label', 'Application (client) ID').should('be.visible');
    cy.contains('label', 'Client secret').should('be.visible');
    cy.contains('label', 'Scopes').should('not.be.visible');
    cy.contains('button', 'Show advanced options').click();
    cy.contains('label', 'Scopes').should('be.visible');
    cy.contains('label', 'Cloud').should('be.visible');
    cy.contains('label', 'Groups claim').should('be.visible');
    cy.contains('label', 'Link to existing users').should('be.visible');
    // the callback URL does not exist before the login method is saved
    cy.contains('Callback URL').should('not.exist');
  });

  it('creates an Entra ID login method with the full configuration', () => {
    cy.intercept('POST', '/api/v2/authenticators/', { statusCode: 201, body: { id: 5 } }).as(
      'post'
    );
    cy.mount(<CreateLoginMethod />, { path: '/create', initialEntries: ['/create?type=entra_id'] });
    cy.get('#name').type('Company Entra ID');
    cy.get('[data-cy="configuration-tenant-id"]').type('11111111-2222-3333-4444-555555555555');
    cy.get('[data-cy="configuration-key"]').type('7a1d3c2e-0000-4000-8000-000000000000');
    cy.get('[data-cy="configuration-secret"]').type('s3cret');
    cy.contains('button', 'Create login method').click();
    cy.wait('@post')
      .its('request.body')
      .should('deep.equal', {
        name: 'Company Entra ID',
        type: 'awx.external_auth.plugins.entra_id',
        enabled: true,
        create_objects: true,
        remove_users: true,
        configuration: {
          TENANT_ID: '11111111-2222-3333-4444-555555555555',
          KEY: '7a1d3c2e-0000-4000-8000-000000000000',
          SECRET: 's3cret',
          LINK_EXISTING_USERS: false,
          SCOPE: ['openid', 'profile', 'email'],
          USERNAME_KEY: 'preferred_username',
          JWT_ALGORITHMS: ['RS256'],
          CLOUD: 'public',
        },
      });
  });

  it('requires the first fields of an Okta login method', () => {
    cy.mount(<CreateLoginMethod />, { path: '/create', initialEntries: ['/create?type=okta'] });
    cy.contains('label', 'Issuer URL').should('be.visible');
    cy.contains('label', 'Client ID').should('be.visible');
    cy.contains('label', 'Client secret').should('be.visible');
    cy.contains('button', 'Create login method').click();
    cy.contains('Name is required');
    cy.contains('Issuer url is required');
    cy.contains('Client secret is required');
  });

  it('warns when existing users can be linked', () => {
    cy.mount(<CreateLoginMethod />, { path: '/create', initialEntries: ['/create?type=okta'] });
    cy.contains('button', 'Show advanced options').click();
    cy.get('[data-cy="link-existing-users-warning"]').should('not.exist');
    cy.get('[data-cy="configuration-link-existing-users-toggle"]').click({ force: true });
    cy.get('[data-cy="link-existing-users-warning"]')
      .should('contain', 'Existing users can be taken over')
      .and('contain', 'Do not turn this on for an identity provider where people can register');
  });

  it('shows the errors of the API at the field', () => {
    cy.intercept('POST', '/api/v2/authenticators/', {
      statusCode: 400,
      body: { configuration: { ISSUER: ['Enter a valid URL.'] } },
    });
    cy.mount(<CreateLoginMethod />, { path: '/create', initialEntries: ['/create?type=okta'] });
    cy.get('#name').type('Okta');
    cy.get('[data-cy="configuration-issuer"]').type('example');
    cy.get('[data-cy="configuration-key"]').type('0oa1abc');
    cy.get('[data-cy="configuration-secret"]').type('s3cret');
    cy.contains('button', 'Create login method').click();
    cy.contains('Enter a valid URL.');
  });

  it('builds the form of an unknown type from the schema (required fields first)', () => {
    cy.intercept('GET', '/api/v2/authenticator_plugins/', {
      body: {
        authenticators: [
          {
            type: 'awx.external_auth.plugins.saml',
            display_name: 'SAML',
            configuration_schema: [
              {
                name: 'IDP_URL',
                required: true,
                default: null,
                type: 'URLField',
                ui_field_label: 'Identity provider URL',
                help_text: 'Where the login starts.',
              },
              {
                name: 'IDP_CERT',
                required: false,
                default: null,
                type: 'CharField',
                ui_field_label: 'Certificate',
              },
            ],
          },
        ],
      },
    });
    cy.mount(<CreateLoginMethod />, { path: '/create', initialEntries: ['/create?type=saml'] });
    cy.contains('label', 'Identity provider URL').should('be.visible');
    cy.contains('label', 'Certificate').should('not.be.visible');
  });
});

describe('EditLoginMethod', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/v2/authenticator_plugins/', {
      fixture: 'authenticator_plugins.json',
    });
    cy.intercept('GET', '/api/v2/authenticators/2/', { fixture: 'authenticator_entra.json' });
  });

  it('never shows the secret and keeps it when left empty', () => {
    cy.intercept('PATCH', '/api/v2/authenticators/2/', { statusCode: 200, body: { id: 2 } }).as(
      'patch'
    );
    cy.mount(<EditLoginMethod />, { path: '/:id/edit', initialEntries: ['/2/edit'] });
    cy.get('#name').should('have.value', 'Company Entra ID');
    cy.get('[data-cy="configuration-secret"]')
      .should('have.value', '')
      .and('have.attr', 'placeholder')
      .and('contain', 'Unchanged');
    cy.contains('Leave empty to keep the current secret.');
    cy.contains('$encrypted$').should('not.exist');
    cy.get('#name').clear().type('Entra');
    cy.contains('button', 'Save login method').click();
    cy.wait('@patch').then(({ request }: { request: { body: PatchBody } }) => {
      expect(request.body.name).to.equal('Entra');
      expect(request.body.configuration.SECRET).to.equal('$encrypted$');
      expect(request.body.configuration.TENANT_ID).to.equal('11111111-2222-3333-4444-555555555555');
      expect(request.body.configuration).not.to.have.property('CALLBACK_URL');
      expect(request.body).not.to.have.property('type');
    });
  });

  it('sends a new secret when one is typed', () => {
    cy.intercept('PATCH', '/api/v2/authenticators/2/', { statusCode: 200, body: { id: 2 } }).as(
      'patch'
    );
    cy.mount(<EditLoginMethod />, { path: '/:id/edit', initialEntries: ['/2/edit'] });
    cy.get('[data-cy="configuration-secret"]').type('new-secret');
    cy.contains('button', 'Save login method').click();
    cy.wait('@patch').its('request.body.configuration.SECRET').should('equal', 'new-secret');
  });
});
