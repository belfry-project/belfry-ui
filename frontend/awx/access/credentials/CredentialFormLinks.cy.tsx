import { EditCredential } from './CredentialForm';

/**
 * A credential with a field that is linked to an external credential can be saved without changes.
 * The link is not created a second time.
 */
const machine = {
  id: 1,
  name: 'Machine',
  kind: 'ssh',
  namespace: 'ssh',
  managed: true,
  inputs: {
    fields: [
      { id: 'username', label: 'Username', type: 'string' },
      { id: 'password', label: 'Password', type: 'string', secret: true, ask_at_runtime: true },
      {
        id: 'ssh_key_data',
        label: 'SSH Private Key',
        type: 'string',
        format: 'ssh_private_key',
        secret: true,
        multiline: true,
      },
    ],
  },
};
const vault = {
  id: 21,
  name: 'HashiCorp Vault Secret Lookup',
  kind: 'external',
  namespace: 'hashivault_kv',
  managed: true,
  inputs: {
    fields: [
      { id: 'url', label: 'Server URL', type: 'string' },
      { id: 'token', label: 'Token', type: 'string', secret: true },
    ],
    required: ['url', 'token'],
  },
};
const credential = {
  id: 10,
  type: 'credential',
  name: 'my cred',
  description: 'd',
  organization: 1,
  credential_type: 1,
  managed: false,
  inputs: { username: 'root', ssh_key_data: '$encrypted$' },
  summary_fields: {
    credential_type: { id: 1, name: 'Machine', kind: 'ssh' },
    organization: { id: 1, name: 'Default' },
    user_capabilities: { edit: true, delete: true },
  },
  related: { input_sources: '/api/v2/credentials/10/input_sources/' },
};

describe('EditCredential with a linked field', () => {
  it('saves without changes and does not create the link again', () => {
    const sent: string[] = [];
    cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
    cy.intercept('GET', '/api/v2/credential_types/*', { count: 2, results: [machine, vault] });
    cy.intercept('GET', '/api/v2/credentials/10/', credential);
    cy.intercept('GET', '/api/v2/credentials/200/', {
      id: 200,
      name: 'vault1',
      kind: 'external',
      credential_type: 21,
      inputs: { url: 'x', token: '$encrypted$' },
    });
    cy.intercept('GET', '/api/v2/credentials/10/input_sources/', {
      count: 1,
      results: [
        {
          id: 77,
          input_field_name: 'password',
          source_credential: 200,
          target_credential: 10,
          metadata: { secret_path: '/secret/a', secret_key: 'pw' },
        },
      ],
    });
    cy.intercept('GET', '/api/v2/organizations/*', {
      count: 1,
      results: [{ id: 1, name: 'Default' }],
    });
    cy.intercept({ method: /PATCH|POST|PUT|DELETE/, url: '/api/v2/**' }, (req) => {
      sent.push(`${req.method} ${req.url.replace(/.*\/api/, '/api')}`);
      if (req.url.includes('credential_input_sources') && req.method === 'POST') {
        req.reply({
          statusCode: 400,
          body: {
            __all__: [
              'Credential input source with this Target credential and Input field name already exists.',
            ],
          },
        });
        return;
      }
      req.reply(credential);
    });
    cy.mount(<EditCredential />, { path: '/:id/', initialEntries: ['/10'] });
    cy.contains('button', 'Save credential').should('be.visible');
    cy.wait(1500);
    cy.contains('button', 'Save credential').click();
    cy.wait(1500).then(() => {
      expect(sent).to.deep.equal(['PATCH /api/v2/credentials/10/']);
    });
  });
});
